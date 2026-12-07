import { ALLDOMAINS_URL } from "./constants";

export type PictureStatus = "ok" | "missing" | "unsupported" | "broken";

export function PictureTip({ status }: { status?: PictureStatus }) {
  if (!status || status === "ok") return null;
  const text =
    status === "unsupported"
      ? "This name has a Pic record, but it isn't a public https:// image, so you're seeing the SKR raven. Set the Pic record to an https:// image URL on AllDomains."
      : status === "broken"
        ? "This name has a picture link, but the image couldn't be loaded, so you're seeing the SKR raven. Check the Pic record on AllDomains and use a public https:// image URL."
        : "No profile picture is set, so you're seeing the SKR raven. If this is your name, set a Pic record on AllDomains.";
  return <p className="banner pp-pic-tip">{text}</p>;
}

export default function MakeChanges({
  domain,
  followsOwner = false,
  renewalWindow = false,
}: {
  domain?: string;
  followsOwner?: boolean;
  renewalWindow?: boolean;
}) {
  return (
    <section className="panel settings pp-manage">
      <h2 className="pp-manage-title">Make changes</h2>
      <p>
        Today, the one thing a holder can change is the profile picture. SKR.site never connects a wallet or asks you to sign. You make the change on AllDomains, and we read it back from Solana.
      </p>
      <ol className="pp-manage-steps">
        <li>Open <a href={ALLDOMAINS_URL} target="_blank" rel="noopener noreferrer">alldomains.id</a> and connect the wallet that owns <span id="pp-manage-name">{domain || "your .skr name"}</span>.</li>
        <li>Open your profile, then tap Records under the name.</li>
        <li>Set the <span className="mono">Pic</span> record to a public https:// image URL. Records can only be edited if the name is unwrapped.</li>
        <li>Come back here and refresh. The new picture usually shows up within a few seconds.</li>
      </ol>
      <p className="note">
        Color and badge choices aren&apos;t saved to your name yet — they&apos;ll come later. The color dots on this page, if you see them, only preview the card on this device.
      </p>
      {followsOwner ? (
        <p className="note">This Passport follows the wallet that owns this name on AllDomains today. If the name was transferred, you&apos;re looking at the new holder&apos;s card.</p>
      ) : null}
      {renewalWindow ? (
        <p className="note">This name is in its AllDomains renewal window. The current owner can renew it at <a href={ALLDOMAINS_URL} target="_blank" rel="noopener noreferrer">alldomains.id</a>.</p>
      ) : null}
    </section>
  );
}
