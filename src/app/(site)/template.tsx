/** Recréé à chaque changement de page : le contenu apparaît en fondu court (voir .page-in dans globals.css). */
export default function SiteTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-in">{children}</div>;
}
