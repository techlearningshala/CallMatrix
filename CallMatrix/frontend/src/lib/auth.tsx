import { createContext, useContext, useState } from "react";
interface AuthCtx {
  user: any;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
const Ctx = createContext<AuthCtx>({} as AuthCtx);
const VALID_EMAIL = "admin@callmatrix.com";
const VALID_PASSWORD = "Admin@123";
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(
    localStorage.getItem("dev_auth") ? { email: VALID_EMAIL } : null
  );
  const login = async (email: string, password: string) => {
    if (email !== VALID_EMAIL || password !== VALID_PASSWORD) {
      throw new Error("Invalid credentials");
    }
    localStorage.setItem("dev_auth", "true");
    setUser({ email });
  };
  const logout = async () => {
    localStorage.removeItem("dev_auth");
    setUser(null);
  };
  return (
    <Ctx.Provider value={{ user, loading: false, login, logout }}>
      {children}
    </Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
