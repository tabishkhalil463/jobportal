import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getPortalSession, getPortalViewer } from "../portal-api";
import { PortalFooter, PortalHeader } from "../portal-chrome";
import Workflow from "../workflow";

const accountRoute = /^\/(password_reset(?:\/done)?|reset\/(?:done|[\w-]+\/[\w-]+))\/$/;
const portalRoute = /^\/(dashboard|profile(?:\/(?:education|work)(?:\/add|\/\d+\/(?:edit|delete))?)?|post|job\/\d+\/(?:apply|edit|delete)|apply\/\d+|application\/\d+(?:\/(?:details|status|withdraw))?)\/$/;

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
      <Workflow key={path} path={path} />
      <PortalFooter viewer={viewer} />
    </>
  );
}
