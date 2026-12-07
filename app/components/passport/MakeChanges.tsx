import { ALLDOMAINS_URL } from "./constants";

export type PictureStatus = "ok" | "missing" | "unsupported" | "broken";

export function PictureTip({ status }: { status?: PictureStatus }) {
  if (!status || status === "ok") return null;
  const text =
    status === "unsupported"
      ? "This picture link isn't supported, so you're seeing the SKR raven. Use a public https://, ipfs:// or ar:// image."
      : status === "broken"
        ? "The picture couldn't be loaded, so you're seeing the SKR raven. Check the Pic record on AllDomains."
        : "No picture is set, so you're seeing the SKR raven. You can add one with a Pic record on AllDomains.";
  return <p className="banner pp-pic-tip">{text}</p>;
}

export default function MakeChanges({ domain }: { domain?: string }) {
  return (
    <section className="panel settings pp-manage">
      <h2 className="pp-manage-title">Make changes</h2>
      <p>
        You can change your profile picture. SKR.site never connects a wallet or asks you to sign. You make the change on AllDomains, and we read it back from Solana.
      </p>
      <ol className="pp-manage-steps">
        <li>Open <a href={ALLDOMAINS_URL} target="_blank" rel="noopener noreferrer">alldomains.id</a> and connect the wallet that owns <span id="pp-manage-name">{domain || "your .skr name"}</span>.</li>
        <li>Open your profile, then tap Records under the name.</li>
        <li>Set the <span className="mono">Pic</span> record to a public https:// image URL, or an ipfs:// or ar:// link.</li>
        <li>Come back here and refresh. The new picture usually shows up within a few seconds.</li>
      </ol>
      <p className="note">
        Color and badge choices aren&apos;t saved yet. The color dots only preview the card on this device.
      </p>
    </section>
  );
}
