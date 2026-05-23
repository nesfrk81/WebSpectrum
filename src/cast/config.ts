// Replace with your Cast Developer Console App ID after registering the custom receiver.
// Set VITE_CAST_APP_ID in a .env file for local development.
export const CAST_APP_ID = import.meta.env.VITE_CAST_APP_ID ?? '';

export const CAST_CONFIGURED = CAST_APP_ID.length > 0;
