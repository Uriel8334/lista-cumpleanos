import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDHFpyy-Mf3Rprzp3wz25PmRLhJFQfo0gg",
  authDomain: "fir-cumple-lista-2026.firebaseapp.com",
  projectId: "s-cumple-lista-2026",
  storageBucket: "s-cumple-lista-2026.firebasestorage.app",
  messagingSenderId: "188876463995",
  appId: "1:188876463995:web:5a6194efacfe4bf591e7de",
};

const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
const db = app ? getFirestore(app) : null;

export { app, db, isFirebaseConfigured };
