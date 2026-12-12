import { SignInPage } from "@/components/auth/SignInPage";

export const metadata = { title: "FactoryLens AI: Sign in" };

export default function SignIn(props: PageProps<"/signin">) {
  return <SignInPage searchParams={props.searchParams} />;
}
