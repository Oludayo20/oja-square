/**
 * Injects a JSON-LD `<script>` block. `dangerouslySetInnerHTML` is the
 * Next.js-documented way to do this.
 *
 * `<` is escaped as `<` because product names, descriptions and
 * reviews are merchant- and buyer-written text: a description containing
 * `</script><script>…` would otherwise close this tag and run as code on
 * oja.com.ng. The escape is still valid JSON, so parsers read it unchanged.
 */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
