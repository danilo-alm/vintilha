import { useQuery } from "@tanstack/react-query";
import { api } from "~/session/api";

export interface Profile {
  name: string;
  email: string;
  twoFactorEnabled: boolean;
}
export const profileKey = ["profile"];

/** Who is signed in. It is not financial, so it is not in the entity store. */
export const useProfile = () =>
  useQuery({
    queryKey: profileKey,
    queryFn: async () => {
      const response = await api("/api/access/profile");
      if (!response.ok) throw new Error("profile");
      return (await response.json()) as Profile;
    },
  });
