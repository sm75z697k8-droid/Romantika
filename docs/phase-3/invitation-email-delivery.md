# V0.9.6.4A — Together at Last: delivery foundation

The workspace invitation creates a single-use, expiring private link. It is not an email transport. The owner may share it using the system share sheet, copy it, or open a branded email draft in their own mail client. The owner must actually send the draft. Do not treat this as a sent or delivered event. Existing links are not regenerated automatically. Server-side activation, approval, recipient matching and explicit acceptance remain unchanged.

## Activation email configuration (administrator, browser only)

Supabase's default SMTP is restricted to project-team recipients. Configure a trusted SMTP sender in Supabase Authentication > Email > SMTP Settings. Do not make the partner a project-team administrator to work around delivery restrictions. Do not use a confirmed user or direct database update to bypass proof of email ownership. Use an email provider that supports verified senders and has an appropriate free tier. Do not expose SMTP credentials or privileged keys in the repository. Disable email link tracking.

Retain the existing invitation template target:
`https://romantika.4b9fgkmtpy.workers.dev/activate#activation={{ .TokenHash }}`

Suggested subject: Romantika — An invitation for two

Suggested template (copy to Auth > Email Templates > Invite user only after confirming existing configuration):
```html
<div style="background:#F8F3F7;padding:32px 16px;font-family:Arial,sans-serif;color:#1F0B16">
 <div style="max-width:480px;margin:auto;background:white;border:1px solid #E5D9E3;border-radius:24px;padding:32px">
 <p style="font-family:Georgia,serif;font-style:italic;color:#650000;font-size:30px;margin:0">Romantika</p>
 <p style="color:#705C6D;font-size:13px">A future we build together.</p>
 <h1 style="font-family:Georgia,serif;font-style:italic;font-size:27px;font-weight:normal">An invitation for two.</h1>
 <p>Your partner has invited you to create your own private Romantika account. Activate it to set your password, then use the separate workspace invitation to join.</p>
 <p><a style="display:inline-block;background:#650000;color:#F8F3F7;border-radius:24px;padding:14px 20px;text-decoration:none" href="https://romantika.4b9fgkmtpy.workers.dev/activate#activation={{ .TokenHash }}">Activate my account</a></p>
 <p style="font-size:12px;color:#705C6D">Only activate if you were expecting this invitation. Do not forward this email. This is an account activation link, not a workspace invitation.</p>
 </div>
</div>
```

Use Supabase dashboard's supported invite/resend action for the unconfirmed account. If it is already confirmed or the token was consumed, follow the administrator recovery procedure in account-activation.md rather than deleting the account. Verify actual inbox receipt and the full two-account flow.

## Remaining gate for automatic sending

An authenticated server-side invitation orchestration must reserve the recipient and bind email proof to the current invitation, use provider credentials stored as Worker secrets, make delivery retries rate-limited and idempotent, and never grant membership on email delivery alone. Provider acceptance, actual delivery and membership acceptance are distinct statuses; only claim delivered from verified provider events. Production delivery is not enabled by this release. No automatic emails, service-role key, schema migration, account creation or data writes are introduced by the delivery UI.
