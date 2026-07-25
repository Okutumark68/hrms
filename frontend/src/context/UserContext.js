import { createContext, useContext, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../lib/api";

const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

export function UserProvider({ children }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState(() => localStorage.getItem("sg_user_id"));

  const { data: switcherUsers = [] } = useQuery({
    queryKey: ["switcher"],
    queryFn: async () => (await api.get("/users/switcher")).data,
  });

  useEffect(() => {
    if (!userId && switcherUsers.length) {
      const chief = switcherUsers.find((u) => u.role === "CHIEF_HR") || switcherUsers[0];
      localStorage.setItem("sg_user_id", chief.id);
      setUserId(chief.id);
    }
  }, [userId, switcherUsers]);

  const { data: user } = useQuery({
    queryKey: ["me", userId],
    queryFn: async () => (await api.get("/me")).data,
    enabled: !!userId,
  });

  const switchUser = (id) => {
    localStorage.setItem("sg_user_id", id);
    setUserId(id);
    qc.clear();
  };

  return (
    <UserContext.Provider value={{ user, userId, switchUser, switcherUsers }}>
      {children}
    </UserContext.Provider>
  );
}
