import DashboardsView from "./DashboardsView";

export const dynamic = "force-dynamic";

export default async function Dashboard360({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year } = await searchParams;
  return <DashboardsView slug="" yRaw={year} />;
}
