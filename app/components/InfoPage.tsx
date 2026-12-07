import "./seekerscan/seekerscan.css";
import "./seekerscan/extra.css";
import AppNav from "./seekerscan/AppNav";
import Foot from "./seekerscan/Foot";

// Plain server-rendered shell for Privacy, Terms and Support (public HTTPS pages the dApp Store checks).
export default function InfoPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="ss">
      <div className="app">
        <AppNav active="info" />
        <main><article className="info">{children}</article></main>
        <Foot />
      </div>
    </div>
  );
}
