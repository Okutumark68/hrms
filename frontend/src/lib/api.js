import axios from "axios";

const api = axios.create({ baseURL: `${process.env.REACT_APP_BACKEND_URL}/api` });

api.interceptors.request.use((config) => {
  const userId = localStorage.getItem("sg_user_id");
  if (userId) config.headers["X-User-Id"] = userId;
  return config;
});

export default api;
