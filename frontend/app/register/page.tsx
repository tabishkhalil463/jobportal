import type { Metadata } from "next";
import AccountPage from "../account-page";

export const metadata: Metadata = { title: "Create an account | JobPortal" };

export default function Register() {
  return <AccountPage mode="register" />;
}
