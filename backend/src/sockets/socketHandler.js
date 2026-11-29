const Message = require('../models/Message');
const User = require('../models/User');

module.exports = (io) => {
  io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // Client joins their own room to receive targeted events
    socket.on('joinRoom', async (userId) => {
      if (!userId) return;
      socket.userId = userId;
      socket.join(`user_${userId}`);
      console.log(`Socket ${socket.id} joined room user_${userId}`);

      // Mark any 'sent' messages for this user as 'delivered' when they come online
      try {
        const pendingMsgs = await Message.find({ receiver: userId, status: 'sent' });
        if (pendingMsgs.length > 0) {
          await Message.updateMany(
            { receiver: userId, status: 'sent' },
            { $set: { status: 'delivered' } }
          );
          const senderIds = [...new Set(pendingMsgs.map((m) => m.sender.toString()))];
          senderIds.forEach((sId) => {
            io.to(`user_${sId}`).emit('messagesDelivered', { receiverId: userId });
          });
        }
      } catch (err) {
        console.error('Delivery sync error:', err.message);
      }
    });

    // Real-time chat message
    socket.on('sendMessage', async ({ senderId, receiverId, text }) => {
      try {
        const receiverRoom = io.sockets.adapter.rooms.get(`user_${receiverId}`);
        const initialStatus = receiverRoom && receiverRoom.size > 0 ? 'delivered' : 'sent';

        const message = await Message.create({
          sender: senderId,
          receiver: receiverId,
          text,
          status: initialStatus,
        });

        const senderUser = await User.findById(senderId).select('shopName mobileNumber');
        const senderName = senderUser?.shopName || senderUser?.mobileNumber || 'New Message';

        const payload = {
          ...message.toObject(),
          senderName,
        };

        io.to(`user_${receiverId}`).emit('receiveMessage', payload);
        io.to(`user_${senderId}`).emit('receiveMessage', payload);
      } catch (error) {
        console.error('Socket sendMessage error:', error.message);
      }
    });

    // Mark conversation messages as 'seen' (blue ticks)
    socket.on('markSeen', async ({ senderId, receiverId }) => {
      try {
        await Message.updateMany(
          { sender: senderId, receiver: receiverId, status: { $ne: 'seen' } },
          { $set: { status: 'seen', isRead: true } }
        );
        io.to(`user_${senderId}`).emit('messagesSeen', { byUserId: receiverId });
      } catch (error) {
        console.error('Socket markSeen error:', error.message);
      }
    });

    // Typing indicator
    socket.on('typing', ({ senderId, receiverId }) => {
      io.to(`user_${receiverId}`).emit('userTyping', { senderId });
    });

    socket.on('disconnect', () => {
      console.log('Client disconnected:', socket.id);
    });
  });
};