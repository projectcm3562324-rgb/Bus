// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore"; // 1. ഇത് പുതിയതായി ചേർക്കുക
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCPA_MUXihGTjuW9ES7g6GxNL0z6jLU-sQ",
  authDomain: "college-bus-pay.firebaseapp.com",
  projectId: "college-bus-pay",
  storageBucket: "college-bus-pay.firebasestorage.app",
  messagingSenderId: "190957523317",
  appId: "1:190957523317:web:9e9cdaf021f1e19dde033c"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app); // 2. ഡാറ്റാബേസ് കണക്ഷനായി ഇത് കൂടി എക്സ്പോർട്ട് ചെയ്യുക