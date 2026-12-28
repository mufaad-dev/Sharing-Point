/** How to get the two keys. The same words in the setup and in the admin panel. */
export function CaptchaHelp({ domain }: { domain: string }) {
  return (
    <ol className="list-decimal space-y-2 pl-5 leading-relaxed marker:text-muted">
      <li>
        Open{" "}
        <a className="font-semibold underline underline-offset-4" href="https://www.google.com/recaptcha/admin/create" target="_blank" rel="noreferrer">
          Google&apos;s reCAPTCHA page
        </a>{" "}
        and sign in with a Google account.
      </li>
      <li>Choose the type Challenge (v2) with the &quot;I&apos;m not a robot&quot; checkbox.</li>
      <li>
        Add {domain ? <strong className="font-semibold break-all">{domain}</strong> : "your domain"} to the list of domains, and submit.
      </li>
      <li>Google now shows a site key and a secret key. Copy both here.</li>
    </ol>
  );
}
