import "../seekerscan/seekerscan.css";
import "../seekerscan/extra.css";
import "./passport.css";
import AppNav from "../seekerscan/AppNav";

const HOME = "https://www.skr.site";

export default function WildcardNotice({
  domain,
  title,
  body,
  searchName,
}: {
  domain: string;
  title: string;
  body: string;
  searchName?: string;
}) {
  const scan = searchName ? `${HOME}/#/skr/${encodeURIComponent(searchName)}` : `${HOME}/#/`;
  return (
    <div className="ss pp">
      <div className="app">
        <AppNav active="passport" base={HOME} />
        <main>
          <section className="panel settings pp-notice">
            <p className="pp-kicker">{domain}</p>
            <h1 className="pp-title display">{title}</h1>
            <p className="pp-lede">{body}</p>
            <p className="pp-links">
              <a href={scan}>Search this name in SeekerScan</a>
              <a href={HOME}>Back to SKR.site</a>
            </p>
          </section>
        </main>
        <footer className="ss-foot">
          <span>SKR.site · read-only, never signs</span>
          <span><a href={`${HOME}/privacy`}>Privacy</a> · <a href={`${HOME}/support`}>Support</a> · <a href={`${HOME}/terms`}>Terms</a></span>
        </footer>
      </div>
    </div>
  );
}
