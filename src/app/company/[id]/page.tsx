import { Dashboard } from "@/features/dashboard/components/Dashboard";

export default async function CompanyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Dashboard gameSessionId={id} />;
}
