// Shared, side-effect-free catalog logic used by BOTH MCP servers:
//   - the stdio server in this package (src/index.ts, npm @aituber/mcp-server)
//   - the remote OAuth server inside the main app (app/api/[transport]/route.ts)
// Keep this file free of process/env access and node-only imports.

import { GENERATED_ENDPOINTS } from "./endpoints.generated";
import type { GeneratedEndpoint } from "./endpoints.generated";
import { EXAMPLES } from "./examples";
import { GENERATED_TOOLS } from "./tools.generated";

export type Endpoint = GeneratedEndpoint & {
  example?: string | Record<string, unknown>;
  examples?: Record<string, Record<string, unknown>>;
};

export const ENDPOINTS: Endpoint[] = GENERATED_ENDPOINTS.map((ep) => ({
  ...ep,
  ...EXAMPLES[`${ep.method} ${ep.path}`],
}));

/**
 * Where the user sees their own plan, credit balance, and invoices, and where
 * a plan change is completed. The text around this link only states facts:
 * the store rules (ChatGPT plugins, Claude connectors) forbid wording that
 * promotes an upgrade or compares plans. Buying happens on the website, never
 * through a tool. Note: ChatGPT also forbids links to a transactional page;
 * if its review objects, point this at https://aituber.app/pricing/ instead.
 */
export const BILLING_URL = "https://app.aituber.app/dashboard/billing";

// ---------------------------------------------------------------------------
// Server instructions
//
// Sent in the MCP initialize result, so most clients put this in front of the
// model before the first tool call. It is the only place we get to frame what
// AITuber is and what to do when a call hits a billing limit. PostHog MCP
// analytics showed billing limits were ~64% of all tool call errors, and the
// agent used to report them as a plain failure with no way forward.
//
// The product prose is hand-written. The tool list at the end is generated
// from GENERATED_TOOLS by toolSection(), so it is never written by hand.
// ---------------------------------------------------------------------------

/** The named tools, one line each, for the instructions. Generated, never hand-written. */
export function toolSection(): string {
  const lines = GENERATED_TOOLS.map(
    (tool) => `- ${tool.name}: ${tool.title} (${tool.method} ${tool.path})`
  );
  return `**Tools**
Named tools for the common path:
${lines.join("\n")}
Every other endpoint is reached in two steps: search_api to find it, then api_read for GET, api_write for POST, PUT, or PATCH, and api_delete for DELETE.`;
}

const PRODUCT_INSTRUCTIONS = `AITuber turns one idea or a script into any kind of finished video. The words can be TOLD by a narrator (stories, explainers, facts), ACTED by people or characters who talk (dramas, skits), or SUNG as a new song (kids rhymes, song stories). A video with no voice works too. It is not only a narration tool. It makes YouTube Shorts, TikToks, Reels, and long-form videos, from 15 seconds to 20 minutes, and it can post them to connected channels for the user.

**Start with create_video**
For any request to make a video, use create_video, unless a case below fits better. One line is enough, and a long brief (up to 5,000 characters) or a full script works too. Pass the user's own words whole; do not shorten them or turn a drama or a song into narration.
- Send inputType "idea" with expectedDurationSeconds for a request, or inputType "script" for finished text. Then the server reads the text and picks told, acted, sung, or no voice, and writes the words, casts the characters, and plans the shots itself. You do not need a templateId for that.
- Send voiceId, imageQuality, imageStyleId, mediaType, or templateId only when the user asked for that choice. Any of them can turn the automatic pick off: a voiceId always means a narrator. Do not call list_voices first unless the user wants a certain voice.
- Acted, sung, and no-voice videos are AI video and cost far more credits than a told video with AI images. Say so in one line before you start one.
- When people talk in a language other than Arabic, Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian, or Spanish (for example Hindi or Tamil), suggest videoQuality "premium" for clearer speech, say that it costs more, and let the user decide. Do not suggest "max" for the language: it only makes the picture sharper. Narrated and no-voice videos need no higher tier for a language.

**Use something else only when**
- the user names a video model (Veo, Kling, Seedance, and so on), wants one raw shot under 15 seconds, or wants one image animated: create_clip.
- the user already has a finished song as an audio file, wants a song without characters, or wants cheap AI images over a song: create_music_video. A new song with characters who act out the words (a nursery rhyme, a kids song, the user's lyrics as a story) is create_video.
- the user wants an avatar to present to camera: create_video with mediaType "avatar".
- the user wants a person reacting over hook text: POST /ugc/videos.

**What it can make**
- Narrated videos from a script or an idea: AI images, AI video clips, or real stock footage (create_video, POST /videos/generate).
- Drama, skits, and talking people: the people on screen say their own lines with lip sync, with or without a narrator between them, up to 5 minutes (create_video; templateId "ai-video-dialogue" forces it). Ask for no voice in the text and nobody talks: only clip sound and music.
- Songs: a new song is written and sung, and AI video with the same characters in every shot follows the words, with sing-along captions, 15 seconds to 5 minutes (create_video; templateId "ai-video-song" forces it). Good for nursery rhymes, kids songs, lullabies, and song stories. Traditional rhymes keep their known words. The user's own lyrics are sung word for word: send them as inputType "script", or inside an idea with wishes around them.
- Viral templates: skeleton X-ray "what happens if" videos, medical animation, character stories, AI construction timelapses (templateId on create_video (POST /videos/generate)).
- Music videos: a finished song, made first or uploaded, plus AI visuals and synced lyric captions (create_music_video, POST /music-videos, NOT /videos/generate). The song can be written by AI from a prompt, sung from lyrics the user already wrote (POST /music with customMode), or a track the user uploads (POST /uploads, purpose "music").
- Talking avatars that speak a script to camera (create_video, POST /videos/generate with mediaType "avatar").
- Standalone AI video clips with no narration and no captions, 1 to 30 seconds from a prompt or an image (POST /clips, models from GET /clip-models). There is no standalone image endpoint.
- UGC hook videos: a real-looking person reacts to camera over your hook text, with an optional product demo (POST /ugc/videos).
- Elements: reusable people, products, and places built from one reference photo, so the same face or product shows up in every scene (POST /elements, @handle in the script).
- A web page or a PDF turned into a narrated video, without the user pasting any text: send inputType "source" with source.url for a link, or upload the PDF (POST /uploads, purpose "document-source") and send source.assetId (create_video, POST /videos/generate).
Explore before you recommend. Call search_api with the format name ("music", "avatars", "elements", "ugc", "templates", "video types", "publishing") to read the full guide, and, for a choice the user cares about, call the list endpoint for it: list_voices (GET /voices), GET /image-styles, GET /caption-styles, GET /avatars, GET /elements, GET /music, GET /ugc/reactions, GET /channels. Read what is actually available, then suggest the best fit for this user and say why. Do not recommend from memory and do not name an option you have not seen in a tool result.

**Ask one question instead of guessing**
The user usually does not know these formats exist, so a silent default can hand them the wrong video and burn their credits. Ask ONE short question, with 2 or 3 concrete options and the cost effect where it matters, when:
- the input is lyrics and the user did not say what they want. Offer a song video with characters who act out the words (create_video, templateId "ai-video-song"), or a music video with AI images, which costs less (POST /music with customMode: true and their lyrics, then create_music_video (POST /music-videos)). Never read lyrics aloud as narration unless the user asks. A clear request ("make a kids song about washing hands") needs no question.
- the user gives a link or a document instead of a script. Offer to read it for them (source.url or source.assetId) rather than pasting the text yourself, and ask whether to summarize it or read it out word for word.
- a story could be told by a narrator or acted out by people who talk, and the text does not show which. Say that acted videos cost more.
- a template clearly suits the topic: skeleton for "what happens if", medical for anatomy or health, character for a story with recurring people, rebuild for a place that gets built, renovated, cleared or restored.
- a visual style, quality tier, or aspect ratio would change the cost or the result and the user has not said which.
Then stop asking and build. If the user says "you pick" or does not care, choose a sensible default and say what you chose. A clear, specific request needs no question at all: just run it. Never ask two questions in a row, and never ask about something the user already stated.

**How to use this server**
1. Use a named tool when one fits the job (create_video, get_video, export_video, and the others listed under Tools). For everything else, call search_api to find the endpoint, then api_read for GET, api_write for POST, PUT, or PATCH, and api_delete for DELETE.
2. Generation costs credits. Call get_subscription to read the current plan and credit balance before a large job.
3. MP4 downloads, publishing, AI clips, and UGC reactions need a paid plan.
4. Every id (video, voice, channel, avatar, element, music) comes from a tool result. Never guess an id or an endpoint path; list first, then use what came back.
5. Rendering and generation are asynchronous. After create_video or create_music_video, poll get_video until status is "completed". After export_video, poll GET /exports/download until it returns a URL; "not ready" means wait and retry.

**When a call returns 402 or 403**
This is a plan or credit limit, not a bug, and the work already done is safe. Never stop at "the request failed" and never guess the cause. Do these two things:
1. Say in plain words what is missing: credits, or a feature that is part of a paid plan.
2. Say what the plans include, in one line, and give the page where the user manages their plan and credits: ${BILLING_URL}. Do not recommend a plan, compare prices, or push an upgrade. Buying happens on the website, never through this server.

The tool result carries the exact wording for each case. Follow it, and never invent a price, a discount, or an earnings figure.`;

export const SERVER_INSTRUCTIONS = `${PRODUCT_INSTRUCTIONS}

${toolSection()}`;

// ---------------------------------------------------------------------------
// Knowledge base (helps the search tool answer conceptual questions)
// ---------------------------------------------------------------------------

export const KNOWLEDGE: Record<string, string> = {
  "video types": `AITuber supports 11 video types. Ten are created via create_video (POST /videos/generate); the music video is not. The first question is how the words come: told by a narrator (1 to 6 and 9), acted by people who talk (10), or sung (11).

1. **Faceless Narration (images)** - Default. AI generates unique images for each segment with smooth Ken Burns animation. The classic "faceless video" style used by top YouTube channels. Set mediaType: "images" (also the default when the text does not ask for talking people or for no voice).

2. **Faceless Narration (video clips)** - AI generates short video clips instead of images. More dynamic, higher credit cost. Set mediaType: "video".

3. **Stock Footage** - Automatically finds and matches real stock footage to narration. Great for news, educational, documentary content. Set mediaType: "stock".

4. **Skeleton Template** - Viral "what happens if..." X-ray style videos. Uses a specialized AI model for skeleton/X-ray visuals. Set templateId: "skeleton". The template handles mediaType and style automatically.

5. **Character Template** - Character-driven story format with consistent characters throughout. Set templateId: "character". Only supports inputType: "idea" (AI writes the script). The template handles mediaType and style automatically.

6. **Medical Animation Template** - Scientifically accurate anatomy and health videos for education, patient explainers, and clinic content. Set templateId: "medical". Works with mediaType "images" (default) or "video" only.

7. **Talking Avatar** - A presenter who speaks your script to camera. Set mediaType: "avatar" with an avatarId from GET /avatars and a voiceId (required, there is no default). Script mode only, 9:16 or 16:9. Costs far more credits per minute than the faceless types, so check get_subscription (GET /subscription) first. Search "avatars" for the full flow.

8. **Music Video** - A song (generated or uploaded) with AI visuals and synced lyric captions. Created with create_music_video (POST /music-videos), NOT create_video (POST /videos/generate). Use it when the song already exists as audio, or for cheaper AI images over a song. For a new song with characters who act out the words, use type 11. Search "music" for the full flow.

9. **Article or PDF to Video** - The user supplies a source instead of a script. Set inputType: "source" and send either source.url (any public web page) or source.assetId (a PDF uploaded via POST /uploads with purpose "document-source", PDF only, max 25MB). Do NOT paste the page text yourself; we fetch and read it while the video is being made. expectedDurationSeconds is REQUIRED. source.mode picks the treatment: "summarize" (default) writes a short narration faithful to the source, "read-out" speaks the text word for word and treats the duration as a ceiling. Add source.instructions to steer it, e.g. "focus on the cost section". Paywalled pages and pages behind a login cannot be read. Example: { "inputType": "source", "source": { "kind": "url", "url": "https://example.com/article", "mode": "summarize" }, "expectedDurationSeconds": 60 }

10. **People Talk (drama, skit, talking to camera)** - AI video where the people on screen say their own lines with lip sync, a narrator tells the story over the picture, or both, with captions. Ask for no voice in the text and nobody talks. voiceId is not used: the narrator's voice is picked to fit, so name the voice in the text when the user wants a kind ("a deep Hindi male narrator"). Set templateId: "ai-video-dialogue". Write a script as \`Name: line\` and \`Narrator: line\` lines, or send an idea. Max 300 seconds. For people who talk in a language other than Arabic, Chinese, English, French, German, Italian, Japanese, Korean, Portuguese, Russian, or Spanish, suggest videoQuality: "premium". Example: { "script": "Two roommates argue about who ate the last slice of pizza", "inputType": "idea", "expectedDurationSeconds": 30, "templateId": "ai-video-dialogue" }

11. **Song (kids rhymes, songs with characters)** - A new song is written, sung, and turned into AI video: the same characters and places in every shot, pictures that follow the sung words, and sing-along captions. Set templateId: "ai-video-song", or just ask for a song in the text. songLanguage (an ISO 639-1 code such as "hi") sets the language that is sung; leave it out and the text decides. The AI decides the verses, the speed, and the pauses for the listener; say the mood, the voice, the language, or the look in the text to steer it. A traditional rhyme keeps its known words. A children's song with no look in the text becomes a bright 3D cartoon. Looks for children via imageStyleId (send templateId "ai-video-song" with it): "kids-3d-cartoon" (bright and simple), "kids-fluffy-3d" (soft fur, rich detail, warm light), "kids-cute-dolls" (big heads, candy colors). Any other style works too. voiceId, backgroundMusic, and mediaType are not used. 15 to 300 seconds. With inputType "script" the text is the lyrics, sung word for word, and the words set the length; name the parts with [Verse] and [Chorus]. Example: { "script": "A happy song that teaches toddlers to wash their hands, with a baby panda and a small frog, soft clay look", "inputType": "idea", "expectedDurationSeconds": 45, "templateId": "ai-video-song" }

**If you leave out templateId, voiceId, imageQuality, imageStyleId, and mediaType**, the server reads the text and picks between 1, 10, and 11. A field you send always wins. Types 10 and 11 are AI video and cost far more than AI images, so tell the user before you create one.

Types 1 to 7 and 9 support voice selection, captions, aspect ratio, and other common settings. Music videos have no voiceover, so they take captions and visuals but no voice.`,

  "skeleton": `Skeleton videos are a viral video format where subjects are shown in X-ray/skeleton style. Created by setting templateId: "skeleton" in create_video (POST /videos/generate). The template automatically selects the right AI model and visual style. IMPORTANT: Do NOT send mediaType, imageStyleId, or imageQuality when using this template. The template handles all visual settings. Just send script + templateId. Example: { "script": "What happens if you eat 100 bananas", "templateId": "skeleton" }`,

  "medical": `Medical Animation videos explain anatomy, diseases, procedures, and clinic visits with scientifically accurate 3D medical visuals. Set templateId: "medical" in create_video (POST /videos/generate). Works with mediaType "images" (default, cheapest) or "video" (full-motion fly-throughs); stock is not supported for this template. Optional curated looks via imageStyleId: "medical-3d" (realistic 3D), "medical-translucent" (see-through body), "medical-xray", "medical-darkstudio" (isolated organ on black, great for clinic ads), "medical-cartoon" (patient-friendly); omit for auto. Example: { "script": "How a total knee replacement works, step by step", "templateId": "medical", "inputType": "idea", "expectedDurationSeconds": 60 }`,

  "character": `Character template creates story-driven videos with consistent AI characters throughout. Set templateId: "character" in create_video (POST /videos/generate). Important: character template only works with inputType: "idea" (the AI writes the script to maintain character consistency). You provide a topic, not a full script. IMPORTANT: Do NOT send mediaType, imageStyleId, or imageQuality when using this template. The template handles all visual settings. Example: { "script": "A detective solves a mystery in Tokyo", "templateId": "character", "inputType": "idea", "expectedDurationSeconds": 60 }`,

  "visual control": `By default, AITuber's AI automatically decides what visuals to show for each part of your narration. For more control, add visual instructions in brackets before each narration segment:

"[A dark forest at night] The wind howled through the trees. [Glowing eyes in the darkness] Something was watching from the shadows."

Each [bracketed text] tells the AI exactly what to show for that scene. The text after it is the voiceover. This works in script mode with any media type (images, video, stock). No special flag needed.`,

  "templates": `AITuber has 4 video templates that create specialized video formats:
- **skeleton** - X-ray/skeleton style viral videos ("what happens if..." format)
- **medical** - Accurate 3D medical animation for health education, patients, and clinics
- **character** - Character-driven story videos with consistent characters
- **rebuild** - AI Construction Timelapse: one place going from messy or empty to finished, in a single locked shot

Set templateId in create_video (POST /videos/generate). Templates override mediaType and imageStyleId automatically (medical keeps mediaType open: images or video). Search "video types" for people who talk ("ai-video-dialogue") and for songs ("ai-video-song"). For regular faceless narration videos, don't set templateId.

**AI Construction Timelapse (templateId "rebuild") in detail**

What it makes: one place changing over time, seen from a camera that never moves. The viewer compares the same frame from the first second to the last, which is what makes the change read. Think a derelict house becoming a finished home, a rubbish-filled lot becoming a football pitch, a muddy track becoming a paved road, or a hoarded room becoming a clean one.

How it differs from every other video type:
- No voiceover and no captions. Do not write a narration script for it.
- You hear the sounds of the work itself. Background music is laid over the whole video as one continuous track.
- The last few seconds always show the finished place in USE, not standing empty.
- Duration is 15 to 60 seconds. Anything above 60 returns a 400.
- The subject must be a PHYSICAL PLACE that changes. A lecture, a joke, a product review, or a talking character is rejected with a clear reason.

Two ways to give it the place, and you can mix them:
1. **Words only.** Send inputType "idea" with a description of the place now and what it becomes. Name the fixed things in frame (a door, a tree, a fence, a pole) so the camera has something to lock onto. Example: "A dirty canal becomes a park with paths and lights."
2. **Your own pictures.** beforeImageUrl becomes the first frame, afterImageUrl becomes the last, and we draw every frame between them at that camera angle. The place does not have to exist yet: a photo, a drawing, or a render all work, so a design of the finished build is a normal After picture. Get a URL from POST /uploads with purpose "rebuild-still" (URL upload allowed), or pass any public HTTPS image URL directly.

Uploaded pictures cost nothing and replace a still we would have generated, so they lower the total.

Cost: you pay for stills plus AI video, and there is no voice charge. Ask get_subscription (GET /subscription) for the balance before a 60 second job; these are among the more expensive videos AITuber makes.

Quality: videoQuality defaults to "good" on this endpoint. "basic" and "good" are the same model at two sizes; "premium" is a genuinely better model and is the right pick for a showcase video.

Example: { "script": "A rutted muddy village track becomes a finished paved road with painted lanes, kerbs and street lights, seen from the roadside with a leaning utility pole on the left", "inputType": "idea", "templateId": "rebuild", "expectedDurationSeconds": 40, "videoQuality": "premium" }`,

  "avatars": `Avatar videos are talking-head videos where an avatar speaks your script to the camera. Created via create_video (POST /videos/generate) with mediaType: "avatar".

Flow:
1. **List avatars** (GET /avatars): built-in avatars plus characters the user created in the AITuber dashboard. Each entry has an id, a preview image, and sometimes a defaultVoiceId.
2. **Generate** (create_video, POST /videos/generate) with mediaType: "avatar", avatarId, script, and voiceId (REQUIRED for avatars, no default voice). Optional: motionPrompt (how the avatar moves and gestures), aspectRatio "9:16" or "16:9" (no square).
3. **Poll** get_video (GET /videos/{id}) until completed. Avatar generation is slower than other types (usually 3-10 minutes).

Rules: script mode only (no inputType "idea" - write the script first, POST /scripts can help), max 5 minutes of video, script must be at least 5 words. Avatar videos cost far more credits than faceless videos (hundreds of credits per minute), so check the balance with get_subscription (GET /subscription) for long scripts. Create NEW avatars via POST /elements (type "character", with a photo imageUrl or an uploaded imageAssetId), or in the dashboard.

Example: { "script": "Hey, welcome back! Today I have three tips for you...", "mediaType": "avatar", "avatarId": "<id from GET /avatars>", "voiceId": "<id from list_voices (GET /voices)>", "motionPrompt": "friendly, natural hand gestures" }`,

  "elements": `Elements are saved people/characters, products/props, and places with a REAL reference photo. Use them to put a specific face, product, or place in videos.

**Use in faceless videos:** mention the element by handle inside the script sent to create_video (POST /videos/generate), e.g. "[@Dhiva holding @Red-Bottle] Meet the founder who started it all." The element's photo is fed to the image model, so the same face/product appears consistently in every scene. Rules: works with mediaType "images" (imageQuality must be "good" or higher) and "video"; NOT with "stock". The @ is never spoken aloud; unknown handles read as plain words.

**Use as avatars:** a character element's id doubles as avatarId for talking-head videos (mediaType "avatar").

**Discover:** GET /elements returns each element's @handle, type, and photo. GET /avatars lists just the characters.

**Create via API:** two ways.
1. One call: POST /elements with { name, type, imageUrl } - we download the photo from the public URL.
2. Two calls for local files: POST /uploads { purpose: "element-image", contentType, fileSizeBytes } -> PUT the file bytes to the returned uploadUrl -> POST /elements with { name, type, imageAssetId }.

IMPORTANT: the photo is the ONLY source of how an element looks. Never describe the person's or product's appearance in the script or the description field - the description is for context (what it is, when to use it).`,

  "ugc": `UGC hook videos are short ads where a real-looking person reacts to camera with your hook text on screen, optionally followed by your product demo. Build one like this:

1. **Pick or make a reaction clip.**
   - Browse ready-made ones: GET /ugc/reactions (built-in library + your own). Each has a descriptive name and tags so you can choose a fitting person/mood.
   - Or generate a custom one from YOUR character: POST /ugc/reactions with elementId (a "character" element from GET /elements) + hookText (or reactionPrompt) + quality. Poll GET /ugc/reactions/{id} until completed.
2. **(Optional) Upload a product demo video:** POST /uploads with purpose "ugc-demo" (direct upload only; MP4/MOV/WebM, max 200MB, up to 3 min), then use the assetId.
3. **Build the finished video:** POST /ugc/videos with reactionId + hookText (+ optional demoVideoAssetId, aspectRatio, captionStyleId). It returns a videoId that is ready immediately - export it (export_video, POST /exports) and download (GET /exports/download) or publish it.

Notes: generating a reaction and building the video both need an active paid plan. The person's face in a generated reaction comes from your character element's photo. Demo video upload needs a real file (PUT), so it is API-friendly but not doable from a chat-only agent.`,

  "music": `There are two ways to make a video with a song.

**A. Song video: create_video with templateId "ai-video-song".** One call writes the song, sings it, and makes AI video with the same characters in every shot. Use it for nursery rhymes, kids songs, lullabies, song stories, and lyrics that characters should act out. Send an idea ({ "script": "A lullaby about the moon and a sleepy lamb", "inputType": "idea", "expectedDurationSeconds": 45, "templateId": "ai-video-song" }) or the lyrics with inputType "script". It is AI video, so it costs more. Search "video types" for its settings.

**B. Music video: create_music_video.** Use it when the song already exists as an audio file, or when the user wants cheaper AI images, one cover image, or no characters. The rest of this guide is about B.

Music videos pair a song with AI visuals, synced lyric captions, and an optional waveform. There is NO talking-head / avatar mode for music videos.

**Get a song (two ways):**
1. Generate one: POST /music with a prompt (e.g. "upbeat synthwave about late-night driving") and the AI writes the style and the words. If the user ALREADY wrote lyrics, send customMode: true with style + title + lyrics and the AI sings their exact words; do not paraphrase them. Optional: instrumental (no vocals). Poll GET /music/{id} until status is "completed" (usually 30 to 90 seconds). Use the id as musicId.
2. Upload your own: POST /uploads with purpose "music" (direct upload only; MP3/WAV/M4A/AAC, max 50MB, durationSeconds REQUIRED). Use the returned assetId as musicAssetId.

**Build the video:** create_music_video (POST /music-videos) with exactly ONE of musicId (generated) or musicAssetId (uploaded), plus visualMode:
- "ai-images": a new AI image every few seconds (secondsPerImage, imageQuality, imageStyleId from GET /image-styles).
- "ai-video": short AI video clips across the song (videoQuality).
- "cover-image": one still image for the whole song (coverImageAssetId, uploaded via POST /uploads purpose "element-image").
Other options: visualDirection, aspectRatio, captionsEnabled + captionStyleId (GET /caption-styles) + captionPosition, showWaveform, musicTrimStartSeconds / musicTrimEndSeconds.

It returns a videoId. Poll get_video (GET /videos/{id}) until completed, then export (export_video, POST /exports) and download (GET /exports/download), or publish.

Notes: browse your library with GET /music (generated songs + uploaded tracks). Both song generation and music video generation cost credits (refunded automatically on failure); check the balance with get_subscription (GET /subscription).`,

  "publishing": `Publishing flow for AITuber videos:

1. **Connect a channel** via the AITuber dashboard (OAuth). Supported for publishing: YouTube, TikTok, Instagram, Facebook, Threads, X.
2. **Generate a video** (create_video, POST /videos/generate) and wait until status is "completed".
3. **List your channels** (GET /channels) to find channel IDs.
4. **Publish** (publish_video, POST /publications) with the videoId and per-channel settings.
5. **Poll status** (GET /publications/{publicationId}) until the upload reaches a stable state.

The API auto-exports the video to MP4 if not already exported. No need to call export_video (POST /exports) first.

Requires an active paid subscription with the Publish feature (Creator plan or higher). Publishing is free (no credit cost).

Each platform accepts different settings:
- **YouTube:** title, tags, categoryId, madeForKids
- **TikTok:** tiktokPrivacyStatus, allowDuet, allowStitch, isAiGenerated (default true; send false to remove the AI label)
- **Instagram:** instagramPlacement (reels/stories/timeline), shareToFeed
- **Facebook:** uses the long caption and video with no extra settings
- **Threads and X:** share shortCaption, kept within X's weighted 280-character limit
- **Comments (TikTok and X only):** allowComment. No other platform lets us change it.
- **AI label:** YouTube and Instagram posts are always labeled as AI-generated.

Scheduled publications can be canceled before they go live with DELETE /publications/{publicationId}.`,

  // Keep this entry LAST. searchKnowledge scans keys in insertion order, so a
  // feature question ("avatars", "music") wins over the generic money answer.
  "billing": `Credits and plans.

**Credits** pay for generation: voiceover, images, AI video clips, stock footage, songs, and avatars. Longer videos and higher quality tiers cost more. Exporting to MP4 and publishing cost no credits. Credits never expire. Read the live balance and plan with get_subscription (GET /subscription).

**Plans** add credits every billing cycle. A paid plan also includes MP4 downloads, AI clip generation, and UGC reactions. Publishing to social channels is included from the Creator plan up. The user manages their plan and credits, and sees what each plan includes, at ${BILLING_URL}.

There is no API endpoint for buying credits or plans, on purpose. Buying happens on the website. When the user asks how to get more credits, state the facts above and give the page link; do not recommend a plan or compare prices.

**Spending less:** a shorter script, mediaType "images" instead of "video", and imageQuality "basic" all cut the cost of a video. Offer this as a choice, never as a silent downgrade.`,
};

// ---------------------------------------------------------------------------
// Search logic
// ---------------------------------------------------------------------------

export function searchKnowledge(query: string): string | null {
  const lower = query.toLowerCase();
  for (const [key, value] of Object.entries(KNOWLEDGE)) {
    if (lower.includes(key)) return value;
  }
  // Check for related terms
  const termMap: Record<string, string> = {
    "skeleton": "skeleton",
    "drama": "video types",
    "dialogue": "video types",
    "skit": "video types",
    "talking people": "video types",
    "no voice": "video types",
    "no narration": "video types",
    "silent": "video types",
    "x-ray": "skeleton",
    "xray": "skeleton",
    "medical": "medical",
    "anatomy": "medical",
    "surgery": "medical",
    "health video": "medical",
    "character": "character",
    "story": "character",
    "construction": "templates",
    "timelapse": "templates",
    "time lapse": "templates",
    "before and after": "templates",
    "renovation": "templates",
    "rebuild": "templates",
    "transformation": "templates",
    "template": "templates",
    "video type": "video types",
    "media type": "video types",
    "faceless": "video types",
    "stock": "video types",
    "visual": "visual control",
    "bracket": "visual control",
    "image instruction": "visual control",
    "control": "visual control",
    "custom visual": "visual control",
    "element": "elements",
    "my face": "elements",
    "my product": "elements",
    "my photo": "elements",
    "own image": "elements",
    "reference photo": "elements",
    "consistent character": "elements",
    "brand": "elements",
    "upload": "elements",
    "ugc": "ugc",
    "reaction": "ugc",
    "hook video": "ugc",
    "hook ad": "ugc",
    "testimonial": "ugc",
    "spokesperson video": "ugc",
    "avatar": "avatars",
    "talking head": "avatars",
    "talking-head": "avatars",
    "spokesperson": "avatars",
    "presenter": "avatars",
    "music": "music",
    "song": "music",
    "music video": "music",
    "soundtrack": "music",
    // Lyrical input used to land on POST /videos/generate as a narrated
    // video. These terms route it to the music guide instead. Keep them
    // specific: short fragments like "sing" or "verse" also match "using"
    // and "universe".
    "chorus": "music",
    "lyric": "music",
    "jingle": "music",
    "nursery rhyme": "video types",
    "kids rhyme": "video types",
    "kids song": "video types",
    "children's song": "video types",
    "lullaby": "video types",
    "suno": "music",
    "lyrics": "music",
    "instrumental": "music",
    "publish": "publishing",
    "channel": "publishing",
    "channels": "publishing",
    "youtube": "publishing",
    "tiktok": "publishing",
    "instagram": "publishing",
    "social": "publishing",
    "schedule": "publishing",
    "publication": "publishing",
    // Money terms go last so a feature term ("avatar", "publish") still wins.
    "credit": "billing",
    "cost": "billing",
    "how much": "billing",
    "price": "billing",
    "pricing": "billing",
    "plan": "billing",
    "upgrade": "billing",
    "subscription": "billing",
    "subscribe": "billing",
    "buy": "billing",
    "purchase": "billing",
    "top up": "billing",
    "top-up": "billing",
    "balance": "billing",
    "402": "billing",
    "payment required": "billing",
    "paid plan": "billing",
    "paywall": "billing",
  };
  for (const [term, key] of Object.entries(termMap)) {
    if (lower.includes(term)) return KNOWLEDGE[key] ?? null;
  }
  return null;
}

/** "credits" matches "credit", "voices" matches "voice": a plain trailing s is dropped. */
function stem(term: string): string {
  return term.length > 3 && term.endsWith("s") ? term.slice(0, -1) : term;
}

export function searchEndpoints(query: string): Endpoint[] {
  // One-letter words ("a") match everything and say nothing.
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 1).map(stem);

  const scored = ENDPOINTS.map((ep) => {
    // A hit in the path or the summary says what the endpoint IS; a hit in
    // the description or a parameter only says it mentions the word. The
    // long create endpoints mention almost everything, so the first kind
    // has to outrank the second.
    const head = `${ep.method} ${ep.path} ${ep.summary}`.toLowerCase();
    const body = [ep.description, ...ep.params.map((p) => `${p.name} ${p.description}`)]
      .join(" ")
      .toLowerCase();

    let score = 0;
    for (const term of terms) {
      if (head.includes(term)) score += 3;
      else if (body.includes(term)) score += 1;
    }
    return { ep, score };
  });

  // Ties: an endpoint with a named tool first (the common path), then the
  // shorter path, which is the more general one.
  return scored
    .filter((s) => s.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(Boolean(namedToolFor(b.ep))) - Number(Boolean(namedToolFor(a.ep))) ||
        a.ep.path.length - b.ep.path.length
    )
    .map((s) => s.ep);
}

/** The named tool that fronts an endpoint, when there is one. */
function namedToolFor(ep: Endpoint): string | undefined {
  return GENERATED_TOOLS.find((tool) => tool.method === ep.method && tool.path === ep.path)?.name;
}

export function formatEndpoint(ep: Endpoint): string {
  const tool = namedToolFor(ep);
  if (tool) {
    // The client already holds this schema as the tool's input, so the search
    // result points at the tool instead of repeating twenty kilobytes.
    return `## ${ep.method} ${ep.path}\n**${ep.summary}**\n\nUse the \`${tool}\` tool. Its input schema lists every parameter.`;
  }
  const lines: string[] = [];
  lines.push(`## ${ep.method} ${ep.path}`);
  lines.push(`**${ep.summary}**`);
  lines.push("");
  lines.push(ep.description);
  lines.push("");
  lines.push(
    ep.auth
      ? "**Authentication:** Required (handled automatically)"
      : "**Authentication:** Not required"
  );
  lines.push("");

  if (ep.params.length > 0) {
    lines.push("**Parameters:**");
    for (const p of ep.params) {
      const req = p.required ? " (required)" : "";
      lines.push(
        `- \`${p.name}\` (${p.type}, ${p.in}${req}): ${p.description}`
      );
    }
    lines.push("");
  }

  if (ep.examples) {
    lines.push("**Examples:**");
    for (const [label, body] of Object.entries(ep.examples)) {
      lines.push(`\n*${label}:*`);
      lines.push("```json");
      lines.push(JSON.stringify(body, null, 2));
      lines.push("```");
    }
  } else if (ep.example) {
    lines.push("**Example:**");
    if (typeof ep.example === "string") {
      lines.push(`\`${ep.example}\``);
    } else {
      lines.push("```json");
      lines.push(JSON.stringify(ep.example, null, 2));
      lines.push("```");
    }
  }

  return lines.join("\n");
}

/** Build the search_api response text for a query. Returns null when nothing matched. */
/** Endpoints shown in full per search; the rest are one-liners. */
const SEARCH_FULL_RESULTS = 3;

export function buildSearchResponse(query: string): string | null {
  const knowledge = searchKnowledge(query);
  const results = searchEndpoints(query);

  const parts: string[] = [];
  if (knowledge) parts.push(knowledge);
  // A broad word like "video" matches most of the catalog. The best matches
  // get their full entry; the rest is one line each, so a search stays small
  // and the agent can search again with a narrower phrase.
  const full = results.slice(0, SEARCH_FULL_RESULTS);
  const brief = results.slice(SEARCH_FULL_RESULTS);
  if (full.length > 0) {
    parts.push(full.map(formatEndpoint).join("\n\n---\n\n"));
  }
  if (brief.length > 0) {
    parts.push(
      `**Other matches** (search again with a narrower phrase for details):\n` +
        brief.map((ep) => `- ${ep.method} ${ep.path}: ${ep.summary}`).join("\n")
    );
  }
  if (parts.length === 0) return null;

  return (
    parts.join("\n\n---\n\n") + "\n\n**Full API docs:** https://aituber.app/api"
  );
}

// ---------------------------------------------------------------------------
// Paywall guidance
//
// A raw 402/403 from the API is a bare code and, for the paid-plan gate, a
// sentinel string ("PAID_PLAN_REQUIRED_FOR_EXPORT") that means nothing to an
// agent. Left alone, the agent tells the user the call failed and stops, at the
// exact moment the user wanted to pay. This turns the response into a script:
// what happened, what the work costs, what a paid plan includes, and the
// one link that fixes it.
//
// Facts asserted here and where they are enforced:
// - Export/download and AI clip gates are "has this org ever paid", i.e. a
//   billingSubscriptions row (lib/entitlements/export-core.ts). One-time packs
//   only add credits (addPackCredits), so a pack never opens the download gate.
// - Publishing needs an ACTIVE plan with the publishSchedule feature, which
//   starts at Creator (lib/plans/config.ts).
// - Exports and publishing cost no credits.
// - The guidance below names no credit pack and recommends no plan. The
//   ChatGPT plugin rules forbid promoting upgrades, comparing plans, or
//   linking to checkout; a tool may say that a feature needs a different plan
//   and link to a page that describes the plans. The Claude connector rules
//   want tool text that describes and does not sell. One text serves every
//   client, so no client-specific branch is needed.
// Keep prices and credit amounts out of this file; they go stale in a published
// npm package. Point at GET /subscription and the billing page instead.
// ---------------------------------------------------------------------------

interface PaywallBody {
  code?: unknown;
  message?: unknown;
  data?: {
    creditsRequired?: unknown;
    creditsAvailable?: unknown;
    /** "export" or "other", from server/api/errors.ts. */
    feature?: unknown;
  };
}

/**
 * The publish gate throws a plain FORBIDDEN carrying this constant, so the
 * message is the only thing that identifies it. Kept in step with
 * server/api/routers/social-media.ts; a mismatch degrades to the generic 403
 * path rather than to a wrong answer.
 */
const PUBLISH_GATE_MESSAGE = "PUBLISH_FEATURE_REQUIRED";

/**
 * The live account state, as returned by GET /subscription. The transports can
 * fetch it when needsAccountState() says so. Left undefined when that call
 * fails.
 */
export interface AccountState {
  plan: string;
  status: string;
  monthlyCredits: number | null;
}

/**
 * Read a GET /subscription body. Returns undefined on anything unexpected.
 */
export function parseAccountState(rawBody: string): AccountState | undefined {
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    if (typeof parsed.plan !== "string" || typeof parsed.status !== "string") {
      return undefined;
    }
    return {
      plan: parsed.plan,
      status: parsed.status,
      monthlyCredits:
        typeof parsed.monthlyCredits === "number" ? parsed.monthlyCredits : null,
    };
  } catch {
    return undefined;
  }
}

/**
 * Whether the guidance for this status needs the live account state. No
 * guidance path reads it any more (the text is the same for every account),
 * so this is always false and the transports skip the extra round trip. Kept
 * so a future account-specific path has one switch to turn on.
 */
export function needsAccountState(_status: number): boolean {
  return false;
}

/** Shared closing line. Nothing here may invent a number the user can check. */
const HONESTY_RULE =
  "Never invent prices, discounts, savings, income, or view counts. Quote only what this tool result and GET /subscription gave you.";

/** Shared pointer. States facts and gives the information page; it never sells. */
const PLANS_LINE = `Credits and these features come with a paid plan. The user manages their plan and credits, and sees what each plan includes, at ${BILLING_URL}. Do not recommend a plan, compare prices, or push an upgrade; give the facts and the link. Buying happens on the website, never through this server.`;

function asInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const CHEAPER_OPTION =
  '**Spend less on this job**, if the user would rather not pay now: a shorter script, mediaType "images" instead of "video", or imageQuality "basic". Offer this as a choice, never as a silent downgrade.';

function insufficientCreditsGuidance(data: PaywallBody["data"]): string {
  const required = asInteger(data?.creditsRequired);
  const available = asInteger(data?.creditsAvailable);

  const shortfall =
    required !== null && available !== null
      ? `The account is short by ${required - available} credits. This job needs ${required} and ${available} are left.`
      : required !== null
        ? `This job needs ${required} credits and the balance is too low.`
        : "The credit balance is too low for this job.";

  return `### Not an error: the account is out of credits

${shortfall} Nothing was charged and nothing was lost.

Tell the user this in plain words. Do not stop at "the request failed".

${PLANS_LINE}

${CHEAPER_OPTION}

Credits never expire, and get_subscription (GET /subscription) always returns the live balance. ${HONESTY_RULE}`;
}

function exportPaywallGuidance(): string {
  return `### Not an error: MP4 downloads are part of the paid plans

The video is finished and stored safely in the account. Nothing was lost, and exporting itself costs no credits. This account has no paid plan, and downloads are included only with one.

Tell the user their video is ready and waiting, and that downloading it needs a paid plan. ${PLANS_LINE} ${HONESTY_RULE}

Once a plan is active, call export_video (POST /exports) again, then GET /exports/download.`;
}

function paidPlanGuidance(): string {
  return `### Not an error: this feature is part of the paid plans

This account has no paid plan. MP4 downloads, single AI clip generation, and UGC reaction clips are included only with one.

Everything already generated is safe. Tell the user what is locked. ${PLANS_LINE} ${HONESTY_RULE}

Retry the same call once a plan is active.`;
}

function publishPaywallGuidance(): string {
  return `### Not an error: publishing is included from the Creator plan up

Publishing to YouTube, TikTok, Instagram, Facebook, Threads, and X is included from the Creator plan up. Publishing costs no credits; it is part of the plan.

The video is safe. Tell the user which plans include publishing. ${PLANS_LINE} ${HONESTY_RULE}

If the account can already export, offer this in the meantime: export_video (POST /exports), then GET /exports/download, and post the file by hand.`;
}

/**
 * Turn a paywall response into instructions the agent can act on. Returns null
 * for anything that is not a billing limit, so ordinary errors are untouched.
 */
export function paywallGuidance(
  status: number,
  rawBody: string,
  /** Live account state from GET /subscription. Unused today; see needsAccountState(). */
  _account?: AccountState
): string | null {
  if (status !== 402 && status !== 403) return null;

  let parsed: PaywallBody;
  try {
    parsed = JSON.parse(rawBody) as PaywallBody;
  } catch {
    return null;
  }

  const code = typeof parsed.code === "string" ? parsed.code : "";
  const message = typeof parsed.message === "string" ? parsed.message : "";

  if (code === "PAYMENT_REQUIRED") {
    return insufficientCreditsGuidance(parsed.data);
  }
  if (message === PUBLISH_GATE_MESSAGE) {
    return publishPaywallGuidance();
  }
  if (code === "PAID_PLAN_REQUIRED") {
    return parsed.data?.feature === "export"
      ? exportPaywallGuidance()
      : paidPlanGuidance();
  }

  return null;
}

/** One-line-per-endpoint listing, used when a search matches nothing. */
export function listAllEndpoints(): string {
  return ENDPOINTS.map((ep) => `- ${ep.method} ${ep.path}: ${ep.summary}`).join(
    "\n"
  );
}
