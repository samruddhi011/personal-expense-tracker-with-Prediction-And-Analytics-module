import axios from 'axios';
import { getToken } from './auth.js';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000/api'
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export async function signup(payload) {
  const { data } = await api.post('/auth/signup', payload);
  return data;
}

export async function login(payload) {
  const { data } = await api.post('/auth/login', payload);
  return data;
}

export async function forgotPassword(payload) {
  const { data } = await api.post('/auth/forgot-password', payload);
  return data;
}

export async function resetPassword(payload) {
  const { data } = await api.post('/auth/reset-password', payload);
  return data;
}

export async function googleAuth(payload) {
  const { data } = await api.post('/auth/google', payload);
  return data;
}

export async function verifyEmail(payload) {
  const { data } = await api.post('/auth/verify-email', payload);
  return data;
}

export async function resendVerification(payload) {
  const { data } = await api.post('/auth/resend-verification', payload);
  return data;
}

export async function getMe() {
  const { data } = await api.get('/users/me');
  return data;
}

export async function setMonthlyLimit(monthlyLimitCents) {
  const { data } = await api.put('/users/me/limit', { monthlyLimitCents });
  return data;
}

export async function listExpenses() {
  const { data } = await api.get('/expenses');
  return data;
}

export async function createExpense(payload) {
  const { data } = await api.post('/expenses', payload);
  return data;
}

export async function deleteExpense(id) {
  const { data } = await api.delete(`/expenses/${id}`);
  return data;
}

export async function getSummary() {
  const { data } = await api.get('/expenses/summary');
  return data;
}

export async function getInsights() {
  const { data } = await api.get('/insights/summary');
  return data;
}

export async function createVoiceSession(payload) {
  const { data } = await api.post('/voice/sessions', payload);
  return data;
}

export async function getVoiceSession(id) {
  const { data } = await api.get(`/voice/sessions/${id}`);
  return data;
}

export async function confirmVoiceSession(id, payload) {
  const { data } = await api.post(`/voice/sessions/${id}/confirm`, payload);
  return data;
}

export async function listReports() {
  const { data } = await api.get('/reports');
  return data;
}

export async function generateReport(payload) {
  return api.post('/reports/generate', payload, { responseType: 'blob' });
}

export async function downloadReport(id) {
  return api.get(`/reports/${id}/download`, { responseType: 'blob' });
}

export async function getNextMonthPrediction() {
  const { data } = await api.get('/predictions/next-month');
  return data;
}



