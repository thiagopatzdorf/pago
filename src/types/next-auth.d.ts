import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      status: "pending" | "approved" | "blocked";
      isPlatformAdmin: boolean;
      activeOrgId: string | null;
    } & DefaultSession["user"];
  }
}
