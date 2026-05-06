import { createContext, useContext, useState } from "react";

interface AuthCtx {
  user: any;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({} as AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(
    localStorage.getItem("dev_auth") ? { email: "dev@local" } : null
  );

  const login = async (email: string, password: string) => {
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