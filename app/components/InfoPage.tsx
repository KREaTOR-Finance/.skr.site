import "./seekerscan/seekerscan.css";
import "./seekerscan/extra.css";
import AppNav from "./seekerscan/AppNav";

// Plain server-rendered shell for Privacy, Terms and Support (public HTTPS pages the dApp Store checks).
export default function InfoPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="ss">
      <div className="app">
        <AppNav active="info" />
        <main><article className="info">{children}</article></main>
        <footer className="ss-foot">
          <span>SKR.site · read-only, never signs</span>
          <span><a href="/privacy">Privacy</a> · <a href="/support">Support</a> · <a href="/terms">Terms</a></span>
        </footer>
      </div>
    </div>
  );
}
