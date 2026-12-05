"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Video,
  WandSparkles,
} from "lucide-react";
import { useWorkspace } from "@/lib/workspace-context";
import {
  activeStatuses,
  formats,
  type ProductSnapshot,
  type VideoType,
  type VideoView,
} from "@/lib/ai-video/contracts";
import styles from "./studio.module.css";

type Creator = {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
};
type Campaign = { id: string; name: string; affiliate: boolean };
type Setup = {
  ready: boolean;
  missing: string[];
  scriptsReady: boolean;
  estimatedUsdPerMinute: number | null;
};
const statusLabels: Record<string, string> = {
  queued: "Queued",
  submitting_presenter: "Starting presenter",
  presenter: "Creating presenter",
  submitting_render: "Preparing composition",
  rendering: "Adding captions & branding",
  storing: "Saving your video",
  completed: "Ready to download",
  failed: "Generation failed",
  needs_review: "Needs operator review",
};
const busyStatus = (status: string) =>
  (activeStatuses as readonly string[]).includes(status);

export default function UgcVideosPage() {
  const { workspaceId } = useWorkspace();
  const [products, setProducts] = useState<ProductSnapshot[]>([]);
  const [creators, setCreators] = useState<Creator[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [productId, setProductId] = useState("");
  const [avatarId, setAvatarId] = useState("");
  const [videoType, setVideoType] = useState<VideoType>(
    "product_recommendation",
  );
  const [script, setScript] = useState("");
  const [campaignId, setCampaignId] = useState("");
  const [approved, setApproved] = useState(false);
  const [rights, setRights] = useState(false);
  const [claims, setClaims] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [videos, setVideos] = useState<VideoView[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [showSetup, setShowSetup] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const currentWorkspace = useRef(workspaceId);
  currentWorkspace.current = workspaceId;
  const requestId = useRef<string | null>(null);
  const product = products.find((p) => p.id === productId);
  const creator = creators.find((c) => c.id === avatarId);
  const selected = videos.find((v) => v.id === selectedVideoId);
  const inProgress = videos.some(
    (v) => busyStatus(v.status) || v.status === "needs_review",
  );
  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;

  const api = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const response = await fetch(`/api/ai-video/${path}`, {
        ...options,
        headers: {
          "Content-Type": "application/json",
          "x-workspace-id": workspaceId || "",
          ...options.headers,
        },
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Request failed");
      return body;
    },
    [workspaceId],
  );

  useEffect(() => {
    const controller = new AbortController();
    setProducts([]);
    setCreators([]);
    setVideos([]);
    setCampaigns([]);
    setSetup(null);
    setScript("");
    setProductId("");
    setAvatarId("");
    setCampaignId("");
    setSelectedVideoId(null);
    setError("");
    setNotice("");
    setBusy(null);
    setRights(false);
    setClaims(false);
    setApproved(false);
    setNextCursor(null);
    setHistoryError("");
    requestId.current = null;
    if (!workspaceId) {
      setLoading(false);
      return () => controller.abort();
    }
    setLoading(true);
    Promise.all([
      api("catalog", { signal: controller.signal }),
      api("avatars", { signal: controller.signal }),
      api("history", { signal: controller.signal }),
    ])
      .then(([catalog, library, history]) => {
        if (controller.signal.aborted) return;
        setProducts(catalog.products);
        setCampaigns(catalog.campaigns);
        setCreators(library.avatars);
        setSetup(library.setup);
        setVideos(history.videos);
        setNextCursor(history.nextCursor);
        setSelectedVideoId(history.videos[0]?.id || null);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [api, workspaceId]);

  useEffect(() => {
    setApproved(false);
    setClaims(false);
    requestId.current = null;
  }, [productId, avatarId, videoType, script, campaignId]);

  useEffect(() => {
    if (!workspaceId || !videos.some((v) => busyStatus(v.status))) return;
    const controller = new AbortController();
    let fetching = false;
    const timer = setInterval(async () => {
      if (fetching) return;
      fetching = true;
      try {
        const data = await api("history", { signal: controller.signal });
        if (!controller.signal.aborted) {
          setVideos((previous) => [
            ...data.videos,
            ...previous.filter(
              (v) => !data.videos.some((fresh: VideoView) => fresh.id === v.id),
            ),
          ]);
          setHistoryError("");
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setHistoryError(
            e instanceof Error ? e.message : "Could not refresh history",
          );
      } finally {
        fetching = false;
      }
    }, 10_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [workspaceId, api, inProgress]);

  async function action(name: string, task: () => Promise<void>) {
    const origin = workspaceId;
    setBusy(name);
    setError("");
    setNotice("");
    try {
      await task();
    } catch (e) {
      if (currentWorkspace.current === origin)
        setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      if (currentWorkspace.current === origin) setBusy(null);
    }
  }
  async function draft() {
    const origin = workspaceId;
    await action("script", async () => {
      const data = await api("scripts", {
        method: "POST",
        body: JSON.stringify({ productId, videoType }),
      });
      if (currentWorkspace.current === origin) {
        setScript(data.script);
        setSelectedVideoId(null);
      }
    });
  }
  async function generate() {
    const origin = workspaceId;
    await action("generate", async () => {
      requestId.current ||= crypto.randomUUID();
      const result = await api("generate", {
        method: "POST",
        body: JSON.stringify({
          productId,
          avatarId,
          videoType,
          script,
          campaignId: campaignId || null,
          approved,
          rightsConfirmed: rights,
          claimsConfirmed: claims,
          requestId: requestId.current,
        }),
      });
      if (currentWorkspace.current !== origin) return;
      const data = await api(`status/${result.id}`);
      if (currentWorkspace.current !== origin) return;
      setVideos((old) => [
        data.video,
        ...old.filter((v) => v.id !== result.id),
      ]);
      setSelectedVideoId(result.id);
      setNotice(
        "Your video is queued. You can leave this page and return to your generation history.",
      );
      setApproved(false);
      requestId.current = null;
    });
  }
  async function download(id: string) {
    await action("download", async () => {
      const data = await api(`media/${id}`);
      window.location.assign(data.url);
    });
  }
  async function associate(id: string, value: string) {
    const origin = workspaceId;
    await action("campaign", async () => {
      await api(`campaign/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ campaignId: value || null }),
      });
      if (currentWorkspace.current === origin) {
        setVideos((old) =>
          old.map((v) =>
            v.id === id ? { ...v, campaignId: value || null } : v,
          ),
        );
        setNotice("Campaign association updated.");
      }
    });
  }
  const canGenerate =
    setup?.ready &&
    product &&
    creator &&
    script.trim().length >= 20 &&
    script.length <= 1200 &&
    approved &&
    rights &&
    claims &&
    !busy &&
    !inProgress;

  return (
    <div className={styles.studio}>
      <div className={styles.heading}>
        <div>
          <div className={styles.eyebrow}>
            <span /> InBFF CREATIVE SUITE
          </div>
          <h1>AI UGC Studio</h1>
          <p>Turn your products into stories worth watching.</p>
        </div>
        <div className={styles.outputBadge}>
          <Video size={16} /> Vertical video <span>9:16 · MP4</span>
        </div>
      </div>
      <div className={styles.intro}>
        <div className={styles.introIcon}>
          <Clapperboard size={26} />
        </div>
        <div>
          <strong>A product. A creator. Your next great ad.</strong>
          <p>
            Choose from your catalog, make the script your own, and let your AI
            presenter bring it to life.
          </p>
        </div>
        <span className={styles.introTag}>Made for Reels, Shorts & TikTok</span>
      </div>
      {!workspaceId && (
        <div className={styles.alert}>
          Create or select a workspace from the{" "}
          <Link href="/dashboard">dashboard</Link> to start.
        </div>
      )}
      {error && (
        <div role="alert" className={styles.error}>
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className={styles.success}>
          <CheckCircle2 size={18} />
          {notice}
        </div>
      )}
      {setup && !setup.ready && (
        <div className={styles.setup}>
          <div>
            <strong>One-time setup needed</strong>
            <p>
              You can explore your catalog and prepare a script. Video
              generation unlocks when your services are configured.
            </p>
          </div>
          <button
            onClick={() => setShowSetup(!showSetup)}
            aria-expanded={showSetup}
          >
            {showSetup ? "Hide checklist" : "View checklist"}
          </button>
          {showSetup && (
            <div className={styles.checklist}>
              <p>Add these server environment variables, then redeploy:</p>
              <ul>
                {setup.missing.map((key) => (
                  <li key={key}>
                    <code>{key}</code>
                  </li>
                ))}
              </ul>
              <p>
                Apply the database migration, configure licensed creator images
                and voices, and enable the recovery schedule. See{" "}
                <code>docs/AI_UGC_SETUP.md</code> in the repository.
              </p>
            </div>
          )}
        </div>
      )}
      {loading ? (
        <div className={styles.empty}>
          <Loader2 className={styles.spin} />
          Loading your studio…
        </div>
      ) : (
        <div className={styles.columns}>
          <div className={styles.editor}>
            <section className={styles.card}>
              <div className={styles.sectionHeading}>
                <span className={styles.step}>1</span>
                <div>
                  <h2>Choose your product</h2>
                  <p>Start with something from your brand catalog.</p>
                </div>
                <span className={styles.count}>{products.length} products</span>
              </div>
              {!products.length ? (
                <div className={styles.empty}>
                  <ImageIcon size={28} />
                  <strong>Your products belong here</strong>
                  <p>
                    Add a brand to bring your existing products into the studio.
                  </p>
                  <Link href="/dashboard/brand-learning">
                    Open Brand Learning
                  </Link>
                </div>
              ) : (
                <div className={styles.products}>
                  {products.map((p) => (
                    <button
                      disabled={!!busy}
                      key={p.id}
                      aria-pressed={productId === p.id}
                      onClick={() => {
                        setProductId(p.id);
                        setScript("");
                        setSelectedVideoId(null);
                      }}
                      className={`${styles.product} ${productId === p.id ? styles.chosen : ""}`}
                    >
                      <div className={styles.productImage}>
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt="" />
                        ) : (
                          <ImageIcon size={26} />
                        )}
                        {productId === p.id && (
                          <span className={styles.tick}>
                            <Check size={13} />
                          </span>
                        )}
                      </div>
                      <span className={styles.brand}>{p.brandName}</span>
                      <strong>{p.name}</strong>
                      <span className={styles.price}>
                        {p.price || "From your catalog"}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
            <section className={styles.card}>
              <div className={styles.sectionHeading}>
                <span className={styles.step}>2</span>
                <div>
                  <h2>Set the direction</h2>
                  <p>A familiar face. A format that fits.</p>
                </div>
              </div>
              <h3 className={styles.label}>
                AI creator <span>Licensed presenters</span>
              </h3>
              {creators.length ? (
                <div className={styles.creators}>
                  {creators.map((c) => (
                    <button
                      key={c.id}
                      disabled={!!busy}
                      aria-pressed={avatarId === c.id}
                      className={`${styles.creator} ${avatarId === c.id ? styles.chosen : ""}`}
                      onClick={() => {
                        setAvatarId(c.id);
                        setSelectedVideoId(null);
                      }}
                    >
                      <img src={c.imageUrl} alt={c.name} />
                      <div>
                        <strong>{c.name}</strong>
                        <span>{c.description}</span>
                      </div>
                      {avatarId === c.id && <CheckCircle2 size={18} />}
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.creatorEmpty}>
                  <ShieldCheck size={24} />
                  <div>
                    <strong>Your creator library is waiting</strong>
                    <p>
                      Add approved avatar images and licensed voices during
                      setup. Only curated creators can be used.
                    </p>
                  </div>
                </div>
              )}
              <h3 className={styles.label}>Video format</h3>
              <div className={styles.formats}>
                {formats.map((format, i) => (
                  <button
                    key={format.id}
                    disabled={!!busy}
                    className={`${styles.format} ${videoType === format.id ? styles.chosen : ""}`}
                    aria-pressed={videoType === format.id}
                    onClick={() => {
                      setVideoType(format.id);
                      setScript("");
                      setSelectedVideoId(null);
                    }}
                  >
                    {i === 0 ? (
                      <Sparkles size={20} />
                    ) : i === 1 ? (
                      <Film size={20} />
                    ) : (
                      <Clapperboard size={20} />
                    )}
                    <strong>{format.name}</strong>
                    <span>{format.description}</span>
                  </button>
                ))}
              </div>
            </section>
            <section className={styles.card}>
              <div className={styles.sectionHeading}>
                <span className={styles.step}>3</span>
                <div>
                  <h2>Make the script yours</h2>
                  <p>Review every word before your creator speaks.</p>
                </div>
              </div>
              <div className={styles.scriptToolbar}>
                <label htmlFor="ugc-script">Your script</label>
                <button
                  disabled={!product || !!busy || !setup?.scriptsReady}
                  onClick={draft}
                >
                  {busy === "script" ? (
                    <Loader2 className={styles.spin} size={16} />
                  ) : (
                    <WandSparkles size={16} />
                  )}
                  {script ? "Draft again" : "Draft with AI"}
                </button>
              </div>
              <textarea
                id="ugc-script"
                disabled={!!busy}
                value={script}
                maxLength={1200}
                onChange={(e) => {
                  setScript(e.target.value);
                  setSelectedVideoId(null);
                }}
                placeholder="Select a product and draft with AI, or write your own script. Start with a hook, describe verified product features, and finish with a clear call to action."
                rows={8}
              />
              <div className={styles.scriptMeta}>
                <span>
                  {wordCount} words · ~{Math.ceil(wordCount / 2.3)} sec
                </span>
                <span>{script.length}/1,200 characters</span>
              </div>
              <div className={styles.disclosure}>
                <ShieldCheck size={17} />
                <p>
                  Your video includes an “AI presenter · Advertisement”
                  disclosure. Avoid personal testimonials and unsupported
                  product claims.
                </p>
              </div>
              <label className={styles.fieldLabel} htmlFor="campaign">
                Campaign <span>Optional</span>
              </label>
              <select
                id="campaign"
                disabled={!!busy}
                value={campaignId}
                onChange={(e) => setCampaignId(e.target.value)}
              >
                <option value="">No campaign association</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.affiliate ? " · Affiliate" : ""}
                  </option>
                ))}
              </select>
              {campaigns.find((c) => c.id === campaignId)?.affiliate && (
                <p className={styles.hint}>
                  An affiliate disclosure will be included. The campaign keeps
                  your affiliate link; MP4 files do not contain clickable links.
                </p>
              )}
              <div className={styles.approvals}>
                <label>
                  <input
                    type="checkbox"
                    checked={rights}
                    disabled={!!busy}
                    onChange={(e) => setRights(e.target.checked)}
                  />
                  <span>
                    I have permission to use the product images, branding,
                    avatar, and voice.
                  </span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={claims}
                    disabled={!!busy || !script}
                    onChange={(e) => setClaims(e.target.checked)}
                  />
                  <span>
                    I’ve checked that the script’s product claims are accurate
                    and supported.
                  </span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={approved}
                    disabled={!!busy || !script}
                    onChange={(e) => setApproved(e.target.checked)}
                  />
                  <span>I approve this exact script for video generation.</span>
                </label>
              </div>
              <button
                className={styles.generate}
                disabled={!canGenerate}
                onClick={generate}
              >
                {busy === "generate" ? (
                  <Loader2 className={styles.spin} size={19} />
                ) : (
                  <Sparkles size={19} />
                )}
                {busy === "generate"
                  ? "Queueing your video…"
                  : inProgress
                    ? "A video is already in progress"
                    : "Generate video"}
              </button>
              <p className={styles.generateNote}>
                Includes captions, product imagery, branding, and a call to
                action.
                <br />
                {setup?.estimatedUsdPerMinute
                  ? `Estimated provider cost: $${((Math.ceil(wordCount / 2.3) / 60) * setup.estimatedUsdPerMinute).toFixed(2)}. Actual charges may vary.`
                  : "Provider charges apply; a cost estimate has not been configured."}{" "}
                Generation runs in the background.
              </p>
            </section>
          </div>
          <aside className={styles.previewColumn}>
            <div className={`${styles.card} ${styles.previewCard}`}>
              <div className={styles.previewTitle}>
                <h2>{selected ? "Your video" : "Creative preview"}</h2>
                <span>
                  {selected?.status === "completed" ? "READY" : "9:16"}
                </span>
              </div>
              <div className={styles.phone}>
                {selected?.videoUrl ? (
                  <video
                    key={selected.id}
                    controls
                    playsInline
                    preload="metadata"
                    poster={selected.thumbnailUrl || undefined}
                    src={selected.videoUrl}
                  />
                ) : (
                  <div className={styles.previewCanvas}>
                    {creator && !selected ? (
                      <img
                        className={styles.avatarPreview}
                        src={creator.imageUrl}
                        alt={creator.name}
                      />
                    ) : (
                      <div className={styles.previewGlow} />
                    )}
                    <span className={styles.previewBrand}>
                      {selected?.product.brandName ||
                        product?.brandName ||
                        "YOUR BRAND"}
                    </span>
                    {!selected && product?.imageUrl && (
                      <img
                        className={styles.productPreview}
                        src={product.imageUrl}
                        alt={product.name}
                      />
                    )}
                    <div className={styles.previewCenter}>
                      {selected && busyStatus(selected.status) ? (
                        <Loader2 size={34} className={styles.spin} />
                      ) : (
                        <Play size={30} />
                      )}
                      <strong>
                        {selected
                          ? statusLabels[selected.status]
                          : product
                            ? product.name
                            : "Your next story"}
                      </strong>
                      <p>
                        {selected?.error ||
                          (selected
                            ? "We’ll update this preview when your video is ready."
                            : "Your product. A fresh perspective.")}
                      </p>
                    </div>
                    <span className={styles.previewCaption}>
                      {selected
                        ? "Generation progress"
                        : "Captions will appear here"}
                    </span>
                    <span className={styles.previewDisclosure}>
                      AI presenter · Advertisement
                    </span>
                  </div>
                )}
              </div>
              {!selected && (
                <p className={styles.previewFootnote}>
                  Layout illustration · The rendered video appears here when
                  ready.
                </p>
              )}
              {selected && (
                <div className={styles.progress} aria-live="polite">
                  {["Presenter", "Composition", "Storage"].map((label, i) => {
                    const stage =
                      selected.status === "completed"
                        ? 3
                        : ["rendering", "submitting_render"].includes(
                              selected.status,
                            )
                          ? 1
                          : selected.status === "storing"
                            ? 2
                            : 0;
                    return (
                      <div key={label} className={stage > i ? styles.done : ""}>
                        {stage > i ? <Check size={14} /> : <span />}
                        {label}
                      </div>
                    );
                  })}
                </div>
              )}
              {selected?.status === "completed" && (
                <>
                  <button
                    className={styles.download}
                    disabled={!!busy}
                    onClick={() => download(selected.id)}
                  >
                    <Download size={17} />
                    Download MP4
                  </button>
                  <label htmlFor="video-campaign" className={styles.fieldLabel}>
                    Associated campaign
                  </label>
                  <select
                    id="video-campaign"
                    disabled={!!busy}
                    value={selected.campaignId || ""}
                    onChange={(e) => associate(selected.id, e.target.value)}
                  >
                    <option value="">No campaign</option>
                    {campaigns.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {selected &&
                ["completed", "failed"].includes(selected.status) && (
                  <button
                    className={styles.more}
                    disabled={!!busy}
                    onClick={() => {
                      setProductId(
                        products.some((p) => p.id === selected.product.id)
                          ? selected.product.id
                          : "",
                      );
                      setAvatarId(
                        creators.find((c) => c.name === selected.avatarName)
                          ?.id || "",
                      );
                      setVideoType(selected.videoType);
                      setScript(selected.script);
                      setCampaignId(selected.campaignId || "");
                      setApproved(false);
                      setClaims(false);
                      setRights(false);
                      setSelectedVideoId(null);
                      requestId.current = null;
                      setNotice(
                        "Settings copied. Review the product, creator and script, then approve a new generation. New provider charges apply.",
                      );
                    }}
                  >
                    Use settings for a new video
                  </button>
                )}
              <div className={styles.specs}>
                <div>
                  <Check size={14} />
                  Vertical MP4
                </div>
                <div>
                  <Check size={14} />
                  Auto captions
                </div>
                <div>
                  <Check size={14} />
                  Brand & product
                </div>
                <div>
                  <Check size={14} />
                  AI disclosure
                </div>
              </div>
            </div>
            <div className={styles.tip}>
              <Sparkles size={19} />
              <div>
                <strong>Good creative starts with a clear story.</strong>
                <p>
                  Keep it focused: one product, one reason to care, one next
                  step. About 55–85 words is a good starting point.
                </p>
              </div>
            </div>
          </aside>
        </div>
      )}
      <section className={`${styles.card} ${styles.history}`}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>Your video library</h2>
            <p>Every generation, from the first draft to the final cut.</p>
          </div>
          <span className={styles.count}>{videos.length} videos</span>
        </div>
        {historyError && (
          <p role="alert" className={styles.historyError}>
            History refresh failed: {historyError}. Retrying shortly.
          </p>
        )}
        {!videos.length ? (
          <div className={styles.historyEmpty}>
            <Film size={30} />
            <div>
              <strong>A little empty. Full of possibility.</strong>
              <p>
                Your generated videos will appear here with previews, downloads,
                and campaign associations.
              </p>
            </div>
          </div>
        ) : (
          <div className={styles.historyGrid}>
            {videos.map((video) => (
              <button
                key={video.id}
                onClick={() => {
                  setSelectedVideoId(video.id);
                  if (video.status === "completed")
                    void action("preview", async () => {
                      const data = await api(`status/${video.id}`);
                      setVideos((old) =>
                        old.map((v) => (v.id === video.id ? data.video : v)),
                      );
                    });
                }}
                className={`${styles.historyItem} ${selectedVideoId === video.id ? styles.chosen : ""}`}
              >
                <div className={styles.historyThumb}>
                  {video.thumbnailUrl ? (
                    <img src={video.thumbnailUrl} alt="" />
                  ) : (
                    <Film size={26} />
                  )}
                  <span
                    className={`${styles.status} ${video.status === "completed" ? styles.ready : ""}`}
                  >
                    {statusLabels[video.status]}
                  </span>
                </div>
                <div className={styles.historyBody}>
                  <strong>{video.product.name}</strong>
                  <span>
                    {video.avatarName} ·{" "}
                    {formats.find((f) => f.id === video.videoType)?.name}
                  </span>
                  <div>
                    <time dateTime={video.createdAt}>
                      {new Date(video.createdAt).toLocaleDateString()}
                    </time>
                    <span>
                      {video.estimatedCostUsd
                        ? `~$${Number(video.estimatedCostUsd).toFixed(2)} est.`
                        : "Cost not configured"}
                    </span>
                  </div>
                  {video.error && <p>{video.error}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
        {nextCursor && (
          <button
            className={styles.more}
            disabled={!!busy}
            onClick={() =>
              action("history", async () => {
                const data = await api(
                  `history?before=${encodeURIComponent(nextCursor)}`,
                );
                setVideos((old) => [
                  ...old,
                  ...data.videos.filter(
                    (v: VideoView) => !old.some((item) => item.id === v.id),
                  ),
                ]);
                setNextCursor(data.nextCursor);
              })
            }
          >
            <RefreshCw size={16} />
            Load older videos
          </button>
        )}
      </section>
    </div>
  );
}
