import axios from 'axios';

// Python Flask AI Predictor microservice runs on port 5001
const AI_BASE_URL = 'http://localhost:5001/api';

const aiApi = axios.create({
  baseURL: AI_BASE_URL,
  timeout: 30000, // Prophet forecasting on 1,826 days takes ~3-5 seconds
});

export const getSalesForecast = async (periods = 30) => {
  const response = await aiApi.post('/predict', { periods });
  return response.data;
};

export const visualSearchProducts = async (base64Image, products) => {
  const response = await aiApi.post('/visual-search', {
    image: base64Image,
    products,
  });
  return response.data;
};