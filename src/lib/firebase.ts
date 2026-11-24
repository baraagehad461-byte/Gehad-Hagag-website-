import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const configured = import.meta.env.VITE_FIREBASE_CONFIG;
const config: FirebaseOptions = configured ? JSON.parse(configured) : firebaseConfig;
const app = initializeApp(config);
export const auth = getAuth(app);
if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL) {
  connectAuthEmulator(auth, import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL, { disableWarnings: true });
}
export const googleAuthProvider = new GoogleAuthProvider();
