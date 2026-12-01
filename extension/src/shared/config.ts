// The one place the backend URL lives. Must also be in manifest host_permissions.
// Local default; for a deployed backend build with:
//   VITE_BACKEND_URL=https://<your-service>.onrender.com npm run build
export const BACKEND_URL: string = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';
