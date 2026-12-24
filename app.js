
// ========================================
// TINY WABBIES
// ========================================

const SUPABASE_URL =
    "https://daepmmggoltendjwujti.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_6VyfY0mj5BdLPsjbk15jxg_RmvrVmro";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

const $ = id => document.getElementById(id);

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
    "video/webm",
    "video/quicktime"
];

let currentUser = null;
let selectedFile = null;
let channel = null;
let sending = false;
let messageMap = new Map();
let refreshTimer = null;
let renderVersion = 0;
let sessionVersion = 0;

const mediaCache = new Map();


// ========================================
// LOGIN
// ========================================

$("login-form").addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        $("login-error").textContent = "";
        $("login-button").disabled = true;
        $("login-button").textContent =
            "Entering our world...";

        try {

            const { data, error } =
                await db.auth.signInWithPassword({
                    email: $("email").value.trim(),
                    password: $("password").value
                });

            if (error) throw error;

            $("password").value = "";

            await openChat(data.user);

        } catch (error) {

            $("login-error").textContent =
                error.message;

        } finally {

            $("login-button").disabled = false;

            $("login-button").textContent =
                "Enter our little world ♡";

        }
    }
);


// ========================================
// OPEN CHAT
// ========================================

async function openChat(user) {

    const version = ++sessionVersion;

    const { data: members, error } = await db
        .from("members")
        .select("id, display_name, avatar_path");

    if (error) throw error;

    if (version !== sessionVersion) return;

    const me = members.find(
        member => member.id === user.id
    );

    if (!me) {
    await db.auth.signOut();

    $("login-screen").hidden = false;
    $("chat-screen").hidden = true;

    $("login-error").textContent =
        "illegal account access.";

    return;
}

    const friend = members.find(
        member => member.id !== user.id
    );

    currentUser = user;
    await loadProfilePhotos();

    $("my-name").textContent = me.display_name;

    $("friend-name").textContent =
        friend?.display_name || "Little Wabbie";

    $("chat-name").textContent =
        friend?.display_name || "Little Wabbie";

    $("login-screen").hidden = true;
    $("chat-screen").hidden = false;

    await subscribeToMessages();

    await loadMessages();

    clearInterval(refreshTimer);

    refreshTimer = setInterval(() => {

        if (currentUser && !document.hidden) {
            loadMessages();
        }

    }, 15000);
}


// ========================================
// LOAD CONVERSATION HISTORY
// ========================================

async function loadMessages() {

    if (!currentUser) return;

    const version = sessionVersion;

    const { data, error } = await db
        .from("messages")
        .select("*")
        .order("created_at", {
            ascending: false
        })
        .order("id", {
            ascending: false
        })
        .limit(100);

    if (version !== sessionVersion) return;

    if (error) {

        $("chat-error").textContent =
            error.message;

        return;
    }

    for (const message of data) {

        messageMap.set(message.id, message);

    }

    await renderMessages();
}


// ========================================
// REAL-TIME MESSAGING
// ========================================

async function subscribeToMessages() {

    if (channel) {
        await db.removeChannel(channel);
    }

    const version = sessionVersion;

    channel = db
        .channel("tiny-wabbies-chat")
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "messages"
            },
            payload => {

                if (version !== sessionVersion) {
                    return;
                }

                messageMap.set(
                    payload.new.id,
                    payload.new
                );

                renderMessages();

            }
        )
        .subscribe(status => {

            if (version !== sessionVersion) {
                return;
            }

            if (status === "SUBSCRIBED") {

                $("connection-status").textContent =
                    "Chat connected ♡";

                loadMessages();

            } else {

                $("connection-status").textContent =
                    "Connecting to chat...";

            }
        });
}


// ========================================
// MEDIA ACCESS
// ========================================

async function getMediaURL(path) {

    const cached = mediaCache.get(path);

    if (
        cached &&
        cached.expires > Date.now()
    ) {
        return cached.url;
    }

    const { data, error } = await db.storage
        .from("wabbie-media")
        .createSignedUrl(path, 3600);

    if (error) return null;

    mediaCache.set(path, {
        url: data.signedUrl,
        expires: Date.now() + 3300000
    });

    return data.signedUrl;
}


// ========================================
// DISPLAY MESSAGES
// ========================================

async function renderMessages() {

    if (!currentUser) return;

    const version = ++renderVersion;

    const userId = currentUser.id;

    const container = $("messages");

    const nearBottom =
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight < 180;

    const previousScroll = container.scrollTop;

    const messages = [...messageMap.values()]
        .sort((a, b) =>
            new Date(a.created_at) -
            new Date(b.created_at) ||
            a.id.localeCompare(b.id)
        );

    const existingIds = Array.from(
        container.querySelectorAll("[data-message-id]")
    ).map(element => element.dataset.messageId);

    const newIds = messages.map(
        message => message.id
    );

    const fragment = document.createDocumentFragment();

    let previousDate = "";

    for (const message of messages) {

        const date = new Date(message.created_at);

        const day = date.toLocaleDateString(
            undefined,
            {
                day: "numeric",
                month: "long",
                year: "numeric"
            }
        );

        if (day !== previousDate) {

            const divider =
                document.createElement("div");

            divider.className = "date-divider";
            divider.textContent = day;

            fragment.appendChild(divider);

            previousDate = day;
        }

        const bubble =
            document.createElement("article");

        bubble.dataset.messageId = message.id;

        const mine =
            message.sender_id === userId;

        bubble.className =
            `message ${mine ? "sent" : "received"}`;

        if (
    message.media_expired ||
    (
        message.media_expires_at &&
        Date.now() >=
            new Date(message.media_expires_at).getTime()
    )
) {
    const expired = document.createElement("div");

    expired.className = "expired-media";

    expired.textContent =
        "⌛ This attachment has expired after 7 days.";

    bubble.appendChild(expired);

} else if (message.media_path) {

            const url = await getMediaURL(
                message.media_path
            );

            if (url) {

                if (message.media_type === "image") {

                    const image =
                        document.createElement("img");

                    image.src = url;
                    image.alt = "Shared image";
                    image.loading = "lazy";
                    image.className = "message-media";

                    bubble.appendChild(image);

                } else {

                    const video =
                        document.createElement("video");

                    video.src = url;
                    video.controls = true;
                    video.playsInline = true;
                    video.preload = "metadata";
                    video.className = "message-media";

                    bubble.appendChild(video);
                }

                const link =
                    document.createElement("a");

                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.className = "media-link";

                link.textContent =
                    "Open original file ↗";

                bubble.appendChild(link);
                
const downloadButton =
    document.createElement("button");

downloadButton.type = "button";
downloadButton.className = "download-button";

downloadButton.textContent =
    message.media_type === "image"
        ? "↓ Download image"
        : "↓ Download video";

downloadButton.onclick = async () => {
    downloadButton.disabled = true;
    downloadButton.textContent = "Downloading...";

    try {
        if (
            message.media_expires_at &&
            Date.now() >=
                new Date(message.media_expires_at).getTime()
        ) {
            throw new Error("This media has expired.");
        }

        const { data, error } = await db.storage
            .from("wabbie-media")
            .download(message.media_path);

        if (error) throw error;

        const blobUrl = URL.createObjectURL(data);

        const anchor = document.createElement("a");

        anchor.href = blobUrl;

        anchor.download =
            "TinyWabbies-" +
            message.media_path.split("/").pop();

        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        setTimeout(() => {
            URL.revokeObjectURL(blobUrl);
        }, 10000);

    } catch (error) {
        alert(error.message);
    } finally {
        downloadButton.disabled = false;

        downloadButton.textContent =
            message.media_type === "image"
                ? "↓ Download image"
                : "↓ Download video";
    }
};

bubble.appendChild(downloadButton);

if (message.media_expires_at) {
    const expiry = document.createElement("p");

    expiry.className = "media-expiry";

    expiry.textContent =
        "Available until " +
        new Date(
            message.media_expires_at
        ).toLocaleString();

    bubble.appendChild(expiry);
}


            } else {

                const notice =
                    document.createElement("p");

                notice.textContent =
                    "Media could not be loaded.";

                bubble.appendChild(notice);
            }
        }

        if (message.content) {

            const text =
                document.createElement("p");

            text.className = "message-text";

            // textContent prevents messages from
            // being interpreted as executable HTML.

            text.textContent = message.content;

            bubble.appendChild(text);
        }

        const time =
            document.createElement("time");

        time.className = "message-time";

        time.dateTime = message.created_at;

        time.textContent = date.toLocaleTimeString(
            [],
            {
                hour: "2-digit",
                minute: "2-digit"
            }
        );

        bubble.appendChild(time);

        fragment.appendChild(bubble);
    }

    if (
        version !== renderVersion ||
        !currentUser ||
        currentUser.id !== userId
    ) {
        return;
    }

    container.replaceChildren(fragment);

    if (nearBottom) {
        container.scrollTop = container.scrollHeight;
    } else {
        container.scrollTop = previousScroll;
    }
}


// ========================================
// SELECT IMAGE OR VIDEO
// ========================================

$("attach-button").addEventListener(
    "click",
    () => $("file-input").click()
);

$("file-input").addEventListener(
    "change",
    event => {

        const file = event.target.files[0];

        if (!file) return;

        $("chat-error").textContent = "";

        if (!ALLOWED_TYPES.includes(file.type)) {

            $("chat-error").textContent =
                "Please select a supported image or video.";

            $("file-input").value = "";

            return;
        }

        if (file.size > MAX_FILE_SIZE) {

            $("chat-error").textContent =
                "Files must be smaller than 20 MB.";

            $("file-input").value = "";

            return;
        }

        selectedFile = file;

        const size =
            (file.size / 1024 / 1024).toFixed(2);

        $("attachment-name").textContent =
            `📎 ${file.name} (${size} MB)`;

        $("attachment-preview").hidden = false;
    }
);

function clearAttachment() {

    selectedFile = null;

    $("file-input").value = "";

    $("attachment-preview").hidden = true;
}

$("remove-attachment").addEventListener(
    "click",
    clearAttachment
);


// ========================================
// SEND MESSAGES AND MEDIA
// ========================================

$("message-form").addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        if (!currentUser || sending) return;

        const content =
            $("message-input").value.trim();

        const file = selectedFile;

        if (!content && !file) return;

        sending = true;

        $("send-button").disabled = true;
        $("attach-button").disabled = true;
        $("remove-attachment").disabled = true;
        $("message-input").disabled = true;
        $("chat-error").textContent = "";

        let mediaPath = null;
        let mediaType = null;
        let uploaded = false;
        let saved = false;

        const userId = currentUser.id;
        const version = sessionVersion;

        const messageId = crypto.randomUUID();

        try {

            if (file) {

                $("send-button").textContent = "…";

                const extensions = {
                    "image/jpeg": "jpg",
                    "image/png": "png",
                    "image/gif": "gif",
                    "image/webp": "webp",
                    "video/mp4": "mp4",
                    "video/webm": "webm",
                    "video/quicktime": "mov"
                };

                const extension =
                    extensions[file.type];

                mediaPath =
                    `${userId}/${crypto.randomUUID()}.${extension}`;

                mediaType =
                    file.type.startsWith("image/")
                        ? "image"
                        : "video";

                const { error: uploadError } =
                    await db.storage
                        .from("wabbie-media")
                        .upload(mediaPath, file, {
                            contentType: file.type,
                            upsert: false
                        });

                if (uploadError) throw uploadError;

                uploaded = true;
            }

            const { data, error } = await db
                .from("messages")
                .insert({
                    id: messageId,
                    sender_id: userId,
                    content: content || null,
                    media_path: mediaPath,
                    media_type: mediaType
                })
                .select()
                .single();

            if (error) throw error;

            saved = true;

            if (version !== sessionVersion) return;

            messageMap.set(data.id, data);

            $("message-input").value = "";
            $("message-input").style.height = "";

            clearAttachment();

            await renderMessages();

            $("messages").scrollTop =
                $("messages").scrollHeight;

        } catch (error) {

            if (uploaded && !saved) {

                // Check whether the message was saved
                // before removing its uploaded file.

                const result = await db
                    .from("messages")
                    .select("id")
                    .eq("id", messageId)
                    .maybeSingle();

                if (!result.error && !result.data) {

                    await db.storage
                        .from("wabbie-media")
                        .remove([mediaPath]);
                }
            }

            if (version === sessionVersion) {

                $("chat-error").textContent =
                    error.message ||
                    "Message could not be sent.";

            }

        } finally {

            sending = false;

            $("send-button").disabled = false;
            $("attach-button").disabled = false;
            $("remove-attachment").disabled = false;
            $("message-input").disabled = false;
            $("send-button").textContent = "➤";

            if (currentUser) {
                $("message-input").focus();
            }
        }
    }
);


// ========================================
// KEYBOARD CONTROLS
// ========================================

$("message-input").addEventListener(
    "keydown",
    event => {

        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {

            event.preventDefault();

            $("message-form").requestSubmit();
        }
    }
);

$("message-input").addEventListener(
    "input",
    event => {

        event.target.style.height = "auto";

        event.target.style.height =
            Math.min(
                event.target.scrollHeight,
                130
            ) + "px";
    }
);


// ========================================
// LOGOUT
// ========================================

async function closeChat() {

    sessionVersion++;
    renderVersion++;

    currentUser = null;

    clearInterval(refreshTimer);

    if (channel) {

        await db.removeChannel(channel);

        channel = null;
    }

    messageMap.clear();
    mediaCache.clear();

    clearAttachment();

    $("message-input").value = "";
    $("chat-error").textContent = "";
    $("messages").replaceChildren();

    $("chat-screen").hidden = true;
    $("login-screen").hidden = false;
}

async function logout() {

    if (sending) {

        $("chat-error").textContent =
            "Please wait for your message to finish sending.";

        return;
    }

    const { error } = await db.auth.signOut();

    if (error) {

        $("chat-error").textContent =
            error.message;

        return;
    }

    await closeChat();
}

$("logout-button").addEventListener(
    "click",
    logout
);

$("mobile-logout").addEventListener(
    "click",
    logout
);

db.auth.onAuthStateChange(event => {

    if (event === "SIGNED_OUT") {

        setTimeout(closeChat, 0);
    }
});


// ========================================
// REFRESH WHEN RETURNING TO THE TAB
// ========================================

document.addEventListener(
    "visibilitychange",
    () => {

        if (!document.hidden && currentUser) {
            loadMessages();
        }
    }
);


// ========================================
// RESTORE LOGIN SESSION
// ========================================

async function initialise() {

    try {

        const { data, error } =
            await db.auth.getSession();

        if (error) throw error;

        if (data.session) {

            await openChat(data.session.user);
        }

    } catch (error) {

        $("login-error").textContent =
            error.message;
    }
}


async function loadProfilePhotos() {
    if (!currentUser) return;

    const { data: members, error } = await db
        .from("members")
        .select("id, avatar_path");

    if (error) return;

    for (const member of members) {
        const element = member.id === currentUser.id
            ? $("my-avatar")
            : $("friend-avatar");

        if (!element) continue;

        element.src = "logo.webp";

        if (!member.avatar_path) continue;

        const { data } = await db.storage
            .from("wabbie-avatars")
            .createSignedUrl(member.avatar_path, 3600);

        if (data) {
            element.src = data.signedUrl;
        }
    }
}

$("avatar-input").addEventListener(
    "change",
    async event => {
        const file = event.target.files[0];

        if (!file || !currentUser) return;

        const userId = currentUser.id;

        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.type)) {
            alert("Please select a JPG, PNG or WebP image.");
            event.target.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            alert("Profile photos must be under 2 MB.");
            event.target.value = "";
            return;
        }

        const path = `${userId}/avatar`;

        try {
            const { error: uploadError } =
                await db.storage
                    .from("wabbie-avatars")
                    .upload(path, file, {
                        upsert: true,
                        contentType: file.type,
                        cacheControl: "60"
                    });

            if (uploadError) throw uploadError;

            const { error } = await db
                .from("members")
                .update({ avatar_path: path })
                .eq("id", userId);

            if (error) throw error;

            await loadProfilePhotos();

        } catch (error) {
            alert(error.message);
        } finally {
            event.target.value = "";
        }
    }
);

setInterval(() => {
    if (currentUser && !document.hidden) {
        loadProfilePhotos();
    }
}, 60000);


initialise();
