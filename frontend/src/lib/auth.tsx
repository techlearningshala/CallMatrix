import { createContext, useContext, useState } from "react";

const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

interface User {
  id: number;
  name: string;
  email: string;
  role_id: number;
  role_name: string;
  role_level: number;
  team_id: number | null;
}

interface AuthCtx {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({} as AuthCtx);

function getStoredUser(): User | null {
  try {
    const u = localStorage.getItem("cm_user");
    return u ? JSON.parse(u) : null;
  } catch { return null; }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(getStoredUser);

  const login = async (email: string, password: string) => {
    const res = await fetch(`${API}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.detail ?? "Login failed");
    }
    const data = await res.json();
    localStorage.setItem("cm_token", data.token);
    localStorage.setItem("cm_user", JSON.stringify(data.user));
    setUser(data.user);
  };

  const logout = async () => {
    localStorage.removeItem("cm_token");
    localStorage.removeItem("cm_user");
    setUser(null);
  };

  return (
    <Ctx.Provider value={{ user, loading: false, login, logout }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);
