export default function NetworkLayout({ children }: { children: React.ReactNode }) {
  // Design review (decision #22): tabs never sit above the title; each Members page puts the views
  // (MembersViews) under its heading, in its toolbar row
  return <div className="v4-members">{children}</div>
}
