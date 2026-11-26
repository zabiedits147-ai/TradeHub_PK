import { io } from 'socket.io-client';

const SOCKET_URL = 'http://localhost:5000';
let socket = null;

export const initSocket = (userId) => {
  if (socket && socket.connected) {
    socket.emit('joinRoom', userId);
    return socket;
  }
  if (socket) {
    socket.disconnect();
  }
  socket = io(SOCKET_URL, { transports: ['websocket'] });
  socket.on('connect', () => {
    console.log('Socket connected:', socket.id);
    socket.emit('joinRoom', userId);
  });
  return socket;
};

export const getSocket = () => socket;

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};