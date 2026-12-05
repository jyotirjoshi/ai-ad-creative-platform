import Link from "next/link";
export default function TryPage() {
  return <main className="mx-auto max-w-3xl space-y-8 px-6 py-16">
    <p className="text-indigo-400">InBFF · AI UGC Studio</p>
    <h1 className="text-4xl font-bold">From your product to a short promotional video.</h1>
    <p className="text-lg text-zinc-400">A guided workflow with an AI presenter. You approve the words before a paid video is generated.</p>
    <ol className="list-decimal space-y-5 pl-6">
      <li><strong>Choose a product.</strong> Start with a clear product photo and factual benefits.</li>
      <li><strong>Choose a creator and format.</strong> Recommendation, showcase, or advertisement.</li>
      <li><strong>Review your script.</strong> Gemini drafts the hook, product details, and call to action. Edit and approve it.</li>
      <li><strong>Generate.</strong> HeyGen creates the talking presenter. Creatomate adds captions, product images, branding, and an AI disclosure.</li>
      <li><strong>Review and download.</strong> Watch the vertical MP4 before publishing. Saved jobs appear in your history.</li>
    </ol>
    <section className="rounded-xl border border-zinc-700 p-6 space-y-3"><h2 className="text-xl font-semibold">What should you expect?</h2><p>Best suited to short, scripted presenter ads with product-image overlays. This version does not show the creator physically using or holding your exact product.</p><p>Quality depends on the licensed creator image, voice, pronunciation, script, and product assets. A finished sample has not yet been validated. Review lip sync, captions, pacing, and factual claims before publishing.</p></section>
    <Link className="inline-block rounded-lg bg-indigo-600 px-6 py-3 font-semibold" href="/dashboard/ugc-videos">Open private Studio</Link>
    <p className="text-sm text-zinc-400">Private pilot access and provider setup are required. This page describes the workflow; it does not simulate a generated video.</p>
  </main>;
}
