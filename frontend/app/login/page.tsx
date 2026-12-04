import type { Metadata } from "next";
import AccountPage from "../account-page";

export const metadata: Metadata = { title: "Sign in | JobPortal" };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  return <AccountPage mode="login" destination={typeof next === "string" ? next : undefined} />;
}
