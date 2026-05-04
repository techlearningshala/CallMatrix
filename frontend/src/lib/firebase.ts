import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyDGl6w8r2hbS5aTw_BORXJZ3mNnWv_mTm4",
  authDomain: "cipher-8249d.firebaseapp.com",
  projectId: "cipher-8249d",
  storageBucket: "cipher-8249d.appspot.com",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
