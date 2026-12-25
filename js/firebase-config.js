// Restaurant-specific settings. While apiKey starts with "REPLACE_" the site runs
// in demo mode: everything is kept in this browser's localStorage.
//
// 1. Paste the web app config from Firebase console > Project settings.
// 2. Set OWNER_EMAIL (lowercase) and use the same address in firestore.rules and storage.rules.
// 3. Enable Google + Anonymous sign-in, publish both rules files, and add your
//    GitHub Pages domain under Authentication > Settings > Authorized domains.

export const firebaseConfig = {
  apiKey: 'REPLACE_WITH_API_KEY',
  authDomain: 'REPLACE_WITH_PROJECT_ID.firebaseapp.com',
  projectId: 'REPLACE_WITH_PROJECT_ID',
  storageBucket: 'REPLACE_WITH_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'REPLACE_WITH_SENDER_ID',
  appId: 'REPLACE_WITH_APP_ID'
};

export const OWNER_EMAIL = 'REPLACE_WITH_OWNER_GMAIL@gmail.com';
