// The one place the backend URL lives. Must also be in manifest host_permissions.
// Local default; for a deployed backend build with:
//   VITE_BACKEND_URL=https://<your-service>.onrender.com npm run build
// The Dojo Coach web app (progress and profile), e.g. https://<site>.netlify.app. Empty = no link shown.
export const WEB_URL: string = (import.meta.env.VITE_WEB_URL || '').replace(/\/$/, '');

export const BACKEND_URL: string = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8000';
