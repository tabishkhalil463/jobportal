import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getPortalSession, getPortalViewer } from "../portal-api";
import { PortalFooter, PortalHeader } from "../portal-chrome";
import Workflow from "../workflow";
import ProfileSettings from "../profile-settings";
import PageNavigation from "../page-navigation";

const accountRoute = /^\/(password_reset(?:\/done)?|reset\/(?:done|[\w-]+\/[\w-]+))\/$/;
const portalRoute = /^\/(dashboard|profile(?:\/(?:education|work)(?:\/add|\/(?:\d+|[a-z0-9_-]{36,240})\/(?:edit|delete))?)?|post|job\/(?:\d+|[a-z0-9_-]{36,240})\/(?:apply|edit|delete)|apply\/(?:\d+|[a-z0-9_-]{36,240})|application\/(?:\d+|[a-z0-9_-]{36,240})(?:\/(?:details|status|withdraw))?)\/$/;

export default async function WorkflowRoute({ params }: { params: Promise<{ workflow: string[] }> }) {
  const path = `/${(await params).workflow.map(encodeURIComponent).join("/")}/`;
  const account = accountRoute.test(path);
  if (!account && !portalRoute.test(path)) notFound();

  const viewer = await getPortalViewer(await getPortalSession());
  if (!account && !viewer.authenticated) redirect(`/login/?next=${encodeURIComponent(path)}`);

  return (
    <>
      <Link className="skip-link" href="#main">Skip to content</Link>
      <PortalHeader viewer={viewer} />
      {path === "/profile/" ? <><div className="jp-width profile-page-navigation"><PageNavigation current="Your account" parent={{ label: "Dashboard", href: "/dashboard/" }} /></div><ProfileSettings /></> : <Workflow key={path} path={path} account={account} />}
      <PortalFooter viewer={viewer} />
    </>
  );
}
