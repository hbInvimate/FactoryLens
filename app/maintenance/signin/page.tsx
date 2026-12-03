import { SignInPage } from "@/components/auth/SignInPage";

export const metadata = { title: "FactoryLens AI: Maintenance sign-in" };

export default function MaintenanceSignIn(props: PageProps<"/maintenance/signin">) {
  return <SignInPage area="maint" dept="maintenance" searchParams={props.searchParams} />;
}
