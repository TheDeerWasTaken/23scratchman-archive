/* ==========================================================================
   23ScratchMan Archive — Zero-live-API Frontend Loader & UI Controllers
   Supports:
     - index.html    (profile, featured projects, favorites, followers/following, paginated profile comments)
     - projects.html (all shared projects + ?view=favorites tab, search, sort, grid/list)
     - project.html  (fixed 2-column grid, 4:3 TurboWarp stage, scrollable sidebar, remixes modal, paginated comments)
     - users.html    (full searchable & paginated followers / following directory)
   ========================================================================== */

(function () {
  "use strict";

  const PAGE = document.body.dataset.page || "home";
  const DEFAULT_THUMB = "assets/avatar.svg";
  const COMMENTS_PAGE_SIZE = 10;
  const USERS_PAGE_SIZE = 48;

  /* Profile Picture History Timeline (newest on the left, oldest on the right) */
  const AVATAR_HISTORY = [
    {
      dateLabel: "Mar 24, 2020",
      caption: "Latest avatar",
      captionHtml:
        'Made by <a class="avatar-history-link" href="https://scratch.mit.edu/users/CrystalKeeper7/" target="_blank" rel="noopener noreferrer">@CrystalKeeper7</a> · <a class="avatar-history-link" href="https://scratch.mit.edu/projects/378604668/" target="_blank" rel="noopener noreferrer">Project ↗</a>',
      src: "assets/avatar-history/2020-03-24.png",
    },
    {
      dateLabel: "Apr 3, 2019",
      caption: "Updated for 1k followers",
      src: "assets/avatar-history/2019-04-03.png",
    },
    {
      dateLabel: "Jul 24, 2018",
      caption: "Archived snapshot",
      src: "assets/avatar-history/2018-07-24.png",
    },
    {
      dateLabel: "Apr 28, 2017",
      caption: "First archived avatar",
      src: "assets/avatar-history/2017-04-28.png",
    },
  ];

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString();
  }

  function formatAsOf(iso) {
    if (!iso) return "Dec 29, 2026";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function renderFooterTimestamp(archive) {
    const raw =
      (archive.meta && archive.meta.exported_at) ||
      archive.exported_at ||
      archive.generated_at ||
      archive.scraped_at ||
      null;
    const label = `All data is accurate as of ${formatAsOf(raw)}`;
    document.querySelectorAll("[data-asof]").forEach((el) => {
      el.textContent = label;
    });
  }

  function renderAvatarHistory(archive) {
    const track = document.getElementById("avatar-history-track");
    if (!track) return;

    const profile = archive.profile || {};
    const externalEntries = Array.isArray(archive.avatar_history) ? archive.avatar_history : [];
    const items = [...AVATAR_HISTORY, ...externalEntries];

    // Only append a dynamic fallback card if no curated history entries exist
    if (!items.length) {
      items.push({
        dateLabel: "Current Avatar",
        caption: `${profile.username || "23ScratchMan"} (active on Scratch)`,
        src: null,
        isCurrent: true,
      });
    }

    track.innerHTML = items
      .map(
        (entry, i) => `
        <div class="avatar-history-card reveal is-visible" role="button" tabindex="0" data-history-index="${i}">
          <span class="sticker-badge">${escapeHtml(entry.dateLabel || "Archived")}</span>
          <div class="avatar-history-img-wrap">
            <img data-history-img="${i}" src="${escapeHtml(entry.src || DEFAULT_THUMB)}" alt="${escapeHtml(entry.caption || entry.dateLabel || "Profile picture")}" loading="lazy" />
          </div>
          <div class="avatar-history-caption">${entry.captionHtml || escapeHtml(entry.caption || "")}</div>
        </div>`
      )
      .join("");

    // Prevent clicking credit/project links from opening the lightbox
    track.querySelectorAll(".avatar-history-link").forEach((link) => {
      link.addEventListener("click", (e) => {
        e.stopPropagation();
      });
    });

    items.forEach((entry, i) => {
      if (entry.isCurrent) {
        const imgEl = track.querySelector(`[data-history-img="${i}"]`);
        if (imgEl) applyImgWithFallbacks(imgEl, CREATOR_AVATAR_CANDIDATES);
      }
    });

    // Click / keyboard-to-enlarge lightbox
    const modal = document.getElementById("avatar-lightbox");
    const closeBtn = document.getElementById("close-avatar-lightbox");
    const lightImg = document.getElementById("avatar-lightbox-img");
    const lightTitle = document.getElementById("avatar-lightbox-title");
    const lightCap = document.getElementById("avatar-lightbox-caption");

    if (modal && closeBtn && lightImg) {
      const openForCard = (card) => {
        const idx = Number(card.getAttribute("data-history-index"));
        const entry = items[idx];
        const renderedImg = card.querySelector("img");
        lightImg.src = renderedImg ? renderedImg.currentSrc || renderedImg.src : DEFAULT_THUMB;
        lightImg.alt = entry.caption || entry.dateLabel || "Profile picture";
        if (lightTitle) lightTitle.textContent = entry.dateLabel || "Profile Picture";
        if (lightCap) {
          if (entry.captionHtml) lightCap.innerHTML = entry.captionHtml;
          else lightCap.textContent = entry.caption || "";
        }
        modal.hidden = false;
      };

      track.querySelectorAll("[data-history-index]").forEach((card) => {
        card.addEventListener("click", () => openForCard(card));
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openForCard(card);
          }
        });
      });
      closeBtn.addEventListener("click", () => { modal.hidden = true; });
      modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) modal.hidden = true; });
    }
  }

  function formatDate(iso) {
    if (!iso) return "Unknown date";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function initials(name) {
    const clean = String(name || "?").replace(/[^a-zA-Z0-9]/g, "");
    return (clean.slice(0, 2) || "?").toUpperCase();
  }

  function resolveThumb(project) {
    return project.thumbnail_local || project.thumbnail_url || DEFAULT_THUMB;
  }

  let CREATOR_AVATAR_CANDIDATES = ["assets/avatar.png", "assets/avatar.jpg", "assets/avatar.gif", "assets/avatar.webp", "assets/avatar.svg"];

  function buildProfileAvatarCandidates(profile) {
    const out = [];
    const push = (v) => {
      if (v && !out.includes(v)) out.push(v);
    };
    // Prioritize real scraped local file if it is NOT the placeholder avatar.svg
    if (profile && profile.avatar_local && !/avatar\.svg$/i.test(profile.avatar_local)) {
      push(profile.avatar_local);
    }
    push("assets/avatar.png");
    push("assets/avatar.jpg");
    push("assets/avatar.jpeg");
    push("assets/avatar.gif");
    push("assets/avatar.webp");
    if (profile && profile.avatar_url) {
      push(profile.avatar_url);
    }
    if (profile && profile.id) {
      push(`https://cdn2.scratch.mit.edu/get_image/user/${profile.id}_90x90.png`);
      push(`https://cdn2.scratch.mit.edu/get_image/user/${profile.id}_60x60.png`);
    }
    push(DEFAULT_THUMB);
    return out;
  }

  function applyImgWithFallbacks(imgEl, candidates) {
    if (!imgEl || !candidates.length) return;
    let idx = 0;
    const tryNext = () => {
      if (idx >= candidates.length) return;
      imgEl.src = candidates[idx++];
    };
    imgEl.onerror = tryNext;
    tryNext();
  }

  function applyCreatorNavbarAvatar() {
    const mono = document.querySelector(".brand-monogram");
    if (!mono || mono.querySelector("img")) return;
    const img = document.createElement("img");
    img.alt = "23ScratchMan";
    let idx = 0;
    const list = CREATOR_AVATAR_CANDIDATES.filter((c) => !/avatar\.svg$/i.test(c));
    const tryNext = () => {
      if (idx >= list.length) {
        img.remove();
        return;
      }
      img.src = list[idx++];
    };
    img.onerror = tryNext;
    mono.appendChild(img);
    tryNext();
  }

  /* Renders a local avatar <img> layered cleanly over a styled monogram fallback */
  function renderAvatar(username, localSrc, fallbackUrl, isOwner, small) {
    const cls = `avatar-chip${isOwner ? " is-owner" : ""}${small ? " is-sm" : ""}`;
    let src = localSrc && !/avatar\.svg$/i.test(localSrc) ? localSrc : "";
    if (!src && isOwner) {
      src = CREATOR_AVATAR_CANDIDATES.find((c) => !/avatar\.svg$/i.test(c)) || "";
    }
    if (!src && fallbackUrl) {
      src = fallbackUrl;
    }
    const imgHtml = src
      ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(username || "")}" loading="lazy" onerror="this.remove();" />`
      : "";
    return `<span class="${cls}" aria-hidden="true">${escapeHtml(initials(username))}${imgHtml}</span>`;
  }

  async function loadArchiveData() {
    if (window.SCRATCH_ARCHIVE && typeof window.SCRATCH_ARCHIVE === "object") {
      return window.SCRATCH_ARCHIVE;
    }
    const resp = await fetch("data/archive.json", { cache: "no-store" });
    if (!resp.ok) throw new Error("Failed to load data/archive.json");
    return await resp.json();
  }

  function initNavbar() {
    const nav = document.querySelector(".site-nav");
    if (!nav) return;
    const onScroll = () => {
      nav.classList.toggle("scrolled", window.scrollY > 18);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  function observeReveals() {
    const items = document.querySelectorAll(".reveal:not(.is-visible)");
    if (!items.length) return;
    if (!("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05, rootMargin: "0px 0px -20px 0px" }
    );
    items.forEach((el) => observer.observe(el));
  }

  function renderSampleBanner(archive) {
    const banner = document.getElementById("sample-banner");
    if (!banner) return;
    if (archive.meta && archive.meta.is_sample) {
      banner.hidden = false;
      banner.innerHTML =
        '<strong>Sample preview data:</strong> Showing placeholder stats &amp; threads with real <code>23ScratchMan</code> profile info and project titles. Run <code>python3 scrape_scratch.py</code> to load your complete offline archive.';
    } else {
      banner.hidden = true;
    }
  }

  function buildProjectCard(project, indexLabel) {
    const stats = project.stats || {};
    const sharedDate = project.dates ? project.dates.shared : project.history?.shared;
    const detailHref = `project.html?id=${encodeURIComponent(project.id)}`;
    return `
      <a class="project-card reveal" href="${detailHref}">
        <div class="project-thumb-wrap">
          <img src="${escapeHtml(resolveThumb(project))}" alt="${escapeHtml(project.title)}" loading="lazy" />
          <span class="project-order-badge">#${escapeHtml(indexLabel)}</span>
        </div>
        <div class="project-card-body">
          <span class="project-date">${escapeHtml(formatDate(sharedDate))}</span>
          <div class="project-title">${escapeHtml(project.title)}</div>
          <div class="project-meta-row">
            <span>👁 ${formatNumber(stats.views)}</span>
            <span>❤ ${formatNumber(stats.loves)}</span>
            <span>★ ${formatNumber(stats.favorites)}</span>
            <span>↻ ${formatNumber(stats.remixes)}</span>
          </div>
        </div>
      </a>
    `;
  }

  function buildFavoriteCard(fav, idx) {
    const stats = fav.stats || {};
    const href = fav.scratch_url || `https://scratch.mit.edu/projects/${fav.id}/`;
    return `
      <a class="project-card reveal" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
        <div class="project-thumb-wrap">
          <img src="${escapeHtml(resolveThumb(fav))}" alt="${escapeHtml(fav.title)}" loading="lazy" />
          <span class="project-order-badge">FAV #${idx + 1}</span>
        </div>
        <div class="project-card-body">
          <span class="project-date">by ${escapeHtml(fav.author || "Scratcher")}</span>
          <div class="project-title">${escapeHtml(fav.title)}</div>
          <div class="project-meta-row">
            <span>❤ ${formatNumber(stats.loves)}</span>
            <span>👁 ${formatNumber(stats.views)}</span>
          </div>
        </div>
      </a>
    `;
  }

  function buildUserCard(u) {
    return `
      <a class="user-card" href="${escapeHtml(u.scratch_url || `https://scratch.mit.edu/users/${u.username}/`)}" target="_blank" rel="noopener noreferrer">
        ${renderAvatar(u.username, u.avatar_local, u.avatar_url, false, false)}
        <div class="user-card-info">
          <div class="user-card-name">${escapeHtml(u.username)}</div>
          <div class="user-card-sub">${escapeHtml(u.country || "Scratcher")}</div>
        </div>
      </a>
    `;
  }

  function buildCommentThread(comment, ownerName) {
    const isOwner = String(comment.author || "").toLowerCase() === String(ownerName || "").toLowerCase();
    const replies = Array.isArray(comment.replies) ? comment.replies : [];
    const repliesHtml = replies.length
      ? `<div class="replies-list">
          ${replies
            .map((r) => {
              const rOwner = String(r.author || "").toLowerCase() === String(ownerName || "").toLowerCase();
              return `
                <div class="reply-item">
                  <div class="comment-head">
                    ${renderAvatar(r.author, r.avatar_local, r.avatar_url, rOwner, true)}
                    <div class="comment-head-text">
                      <div class="comment-author">
                        ${escapeHtml(r.author)}
                        ${rOwner ? '<span class="owner-pill">Creator</span>' : ""}
                      </div>
                      <div class="comment-date">${escapeHtml(formatDate(r.date))}</div>
                    </div>
                  </div>
                  <p class="comment-body">${escapeHtml(r.content)}</p>
                </div>
              `;
            })
            .join("")}
        </div>`
      : "";

    return `
      <article class="comment-thread reveal is-visible">
        <div class="comment-head">
          ${renderAvatar(comment.author, comment.avatar_local, comment.avatar_url, isOwner, false)}
          <div class="comment-head-text">
            <div class="comment-author">
              ${escapeHtml(comment.author)}
              ${isOwner ? '<span class="owner-pill">Creator</span>' : ""}
            </div>
            <div class="comment-date">${escapeHtml(formatDate(comment.date))}</div>
          </div>
        </div>
        <p class="comment-body">${escapeHtml(comment.content)}</p>
        ${repliesHtml}
      </article>
    `;
  }

  function mountPaginatedComments({ container, button, comments, ownerName, pageSize }) {
    if (!container) return;
    let shown = 0;

    if (!comments.length) {
      container.innerHTML = '<div class="info-card"><p class="muted" style="margin:0;">No comments archived yet.</p></div>';
      if (button) button.hidden = true;
      return;
    }

    container.innerHTML = "";
    const appendBatch = () => {
      const next = comments.slice(shown, shown + pageSize);
      container.insertAdjacentHTML(
        "beforeend",
        next.map((c) => buildCommentThread(c, ownerName)).join("")
      );
      shown += next.length;
      if (button) {
        const remaining = comments.length - shown;
        if (remaining <= 0) {
          button.hidden = true;
        } else {
          button.hidden = false;
          button.textContent = `Load more comments (${formatNumber(remaining)} remaining)`;
        }
      }
      observeReveals();
    };

    appendBatch();
    if (button) {
      button.onclick = appendBatch;
    }
  }

  /* ---------------- HOME PAGE (index.html) ---------------- */
  function renderHome(archive) {
    const profile = archive.profile || {};
    const projects = archive.projects || [];
    const favorites = archive.favorites || [];
    const followers = archive.followers || [];
    const following = archive.following || [];
    const profileComments = archive.profile_comments || [];
    const counts = (archive.meta && archive.meta.counts) || {};

    const avatarEl = document.getElementById("profile-avatar");
    if (avatarEl) {
      avatarEl.alt = profile.username || "23ScratchMan";
      applyImgWithFallbacks(avatarEl, CREATOR_AVATAR_CANDIDATES);
    }

    const setText = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };

    setText("profile-username", profile.username || "23ScratchMan");
    setText("profile-joined", "Joined " + formatDate(profile.joined));
    setText("profile-country", profile.country || "Canada");
    setText("profile-bio", profile.bio || "");
    setText("profile-status", profile.status || "");

    setText("stat-projects", formatNumber(counts.projects ?? projects.length));
    setText("stat-followers", formatNumber(counts.followers ?? followers.length));
    setText(
      "stat-views",
      formatNumber(counts.total_views ?? projects.reduce((s, p) => s + (p.stats?.views || 0), 0))
    );

    const profileLink = document.getElementById("scratch-profile-link");
    if (profileLink && profile.scratch_url) profileLink.href = profile.scratch_url;

    const showAllBtn = document.getElementById("show-all-projects-btn");
    if (showAllBtn) showAllBtn.textContent = `Show all ${formatNumber(projects.length)} projects →`;

    const viewAllFavsBtn = document.getElementById("view-all-favorites-btn");
    if (viewAllFavsBtn) viewAllFavsBtn.textContent = `View all ${formatNumber(favorites.length)} favourites →`;

    const featuredGrid = document.getElementById("featured-projects-grid");
    if (featuredGrid) {
      featuredGrid.innerHTML = projects.slice(0, 6).map((p, i) => buildProjectCard(p, p.order || i + 1)).join("");
    }

    const favGrid = document.getElementById("favorites-grid");
    if (favGrid) {
      const slice = favorites.slice(0, 6);
      favGrid.innerHTML = slice.length
        ? slice.map((f, i) => buildFavoriteCard(f, i)).join("")
        : '<p class="muted">No favourites exported yet.</p>';
    }

    // Followers preview (Following card/tab removed cleanly from profile page)
    const followersLabel = document.getElementById("followers-count-label");
    if (followersLabel) {
      followersLabel.textContent = `${formatNumber(followers.length)} archived followers`;
    }
    const viewAllUsersBtn = document.getElementById("view-all-users-btn");
    if (viewAllUsersBtn) {
      viewAllUsersBtn.href = "users.html?tab=followers";
      viewAllUsersBtn.textContent = `View all ${formatNumber(followers.length)} followers →`;
    }
    const socialGrid = document.getElementById("social-users-grid");
    if (socialGrid) {
      socialGrid.innerHTML = followers.length
        ? followers.slice(0, 12).map(buildUserCard).join("")
        : '<p class="muted">No followers archived yet.</p>';
    }

    // Profile comments (paginated: 10 threads per batch)
    const commentsMeta = document.getElementById("profile-comments-count");
    if (commentsMeta) {
      const totalAll = profileComments.reduce((s, c) => s + 1 + (c.replies ? c.replies.length : 0), 0);
      commentsMeta.textContent = `${formatNumber(profileComments.length)} top-level threads · ${formatNumber(totalAll)} total comments & replies`;
    }

    mountPaginatedComments({
      container: document.getElementById("profile-comments-list"),
      button: document.getElementById("load-more-comments"),
      comments: profileComments,
      ownerName: profile.username || "23ScratchMan",
      pageSize: COMMENTS_PAGE_SIZE,
    });

    renderHallOfFame(archive);
    renderEraTimeline(archive);
    renderAvatarHistory(archive);
    observeReveals();
  }

  /* ---------------- CATALOG PAGE (projects.html) ---------------- */
  function renderCatalog(archive) {
    const sharedProjects = archive.projects || [];
    const favoriteProjects = archive.favorites || [];
    const params = new URLSearchParams(window.location.search);
    let activeView = params.get("view") === "favorites" ? "favorites" : "shared";
    let activeYear = params.get("year") && /^\d{4}$/.test(params.get("year")) ? Number(params.get("year")) : null;
    const yearPill = document.getElementById("catalog-year-pill");

    const grid = document.getElementById("catalog-grid");
    const countLabel = document.getElementById("catalog-count");
    const heading = document.getElementById("catalog-heading");
    const eyebrow = document.getElementById("catalog-eyebrow");
    const searchInput = document.getElementById("catalog-search");
    const sortSelect = document.getElementById("catalog-sort");
    const gridBtn = document.getElementById("view-grid-btn");
    const listBtn = document.getElementById("view-list-btn");
    const tabSharedCount = document.getElementById("catalog-tab-shared-count");
    const tabFavCount = document.getElementById("catalog-tab-fav-count");

    if (tabSharedCount) tabSharedCount.textContent = formatNumber(sharedProjects.length);
    if (tabFavCount) tabFavCount.textContent = formatNumber(favoriteProjects.length);

    const getDate = (p) => new Date((p.dates && p.dates.shared) || (p.history && p.history.shared) || 0).getTime() || 0;

    const applyFilters = () => {
      const sourceList = activeView === "favorites" ? favoriteProjects : sharedProjects;
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      const sortBy = sortSelect ? sortSelect.value : "order";

      document.querySelectorAll("[data-catalog-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-catalog-tab") === activeView);
      });

      if (eyebrow) eyebrow.textContent = activeView === "favorites" ? "Curated Picks" : "Complete Catalog";
      if (heading) {
        heading.innerHTML =
          activeView === "favorites"
            ? 'All favourited <span class="accent-word">projects</span>'
            : 'Every shared <span class="accent-word">project</span>';
      }

      if (yearPill) {
        if (activeYear && activeView === "shared") {
          yearPill.hidden = false;
          yearPill.innerHTML = `<button class="btn btn-dark btn-sm" id="clear-year-filter" type="button">Year: ${activeYear} ✕</button>`;
          const clearBtn = document.getElementById("clear-year-filter");
          if (clearBtn) {
            clearBtn.addEventListener("click", () => {
              activeYear = null;
              const url = new URL(window.location.href);
              url.searchParams.delete("year");
              window.history.replaceState({}, "", url.toString());
              applyFilters();
            });
          }
        } else {
          yearPill.hidden = true;
          yearPill.innerHTML = "";
        }
      }

      let list = sourceList.filter((p) => {
        if (activeYear && activeView === "shared") {
          const d = new Date((p.dates && (p.dates.shared || p.dates.created)) || 0);
          if (Number.isNaN(d.getTime()) || d.getFullYear() !== activeYear) return false;
        }
        if (!q) return true;
        const hay = `${p.title || ""} ${p.author || ""} ${p.instructions || ""} ${p.notes_and_credits || ""} ${p.id || ""}`.toLowerCase();
        return hay.includes(q);
      });

      list = list.slice();
      if (sortBy === "newest") list.sort((a, b) => getDate(b) - getDate(a));
      else if (sortBy === "oldest") list.sort((a, b) => getDate(a) - getDate(b));
      else if (sortBy === "views") list.sort((a, b) => (b.stats?.views || 0) - (a.stats?.views || 0));
      else if (sortBy === "loves") list.sort((a, b) => (b.stats?.loves || 0) - (a.stats?.loves || 0));
      else if (sortBy === "remixes") list.sort((a, b) => (b.stats?.remixes || 0) - (a.stats?.remixes || 0));
      else if (activeView === "shared") list.sort((a, b) => (a.order || 0) - (b.order || 0));

      if (countLabel) {
        const noun = activeView === "favorites" ? "favourites" : "projects";
        countLabel.textContent = `Showing ${formatNumber(list.length)} of ${formatNumber(sourceList.length)} ${noun}`;
      }

      if (grid) {
        if (!list.length) {
          grid.innerHTML = '<p class="muted">No items matched your search.</p>';
        } else if (activeView === "favorites") {
          grid.innerHTML = list.map((f, idx) => buildFavoriteCard(f, idx)).join("");
        } else {
          grid.innerHTML = list.map((p, idx) => buildProjectCard(p, p.order || idx + 1)).join("");
        }
      }
      observeReveals();
    };

    document.querySelectorAll("[data-catalog-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeView = btn.getAttribute("data-catalog-tab") === "favorites" ? "favorites" : "shared";
        const url = new URL(window.location.href);
        url.searchParams.set("view", activeView);
        window.history.replaceState({}, "", url.toString());
        applyFilters();
      });
    });

    if (searchInput) searchInput.addEventListener("input", applyFilters);
    if (sortSelect) sortSelect.addEventListener("change", applyFilters);

    if (gridBtn && listBtn && grid) {
      gridBtn.addEventListener("click", () => {
        grid.classList.remove("list-view");
        gridBtn.classList.add("active");
        listBtn.classList.remove("active");
      });
      listBtn.addEventListener("click", () => {
        grid.classList.add("list-view");
        listBtn.classList.add("active");
        gridBtn.classList.remove("active");
      });
    }

    applyFilters();
  }

  /* ---------------- USERS DIRECTORY PAGE (users.html) ---------------- */
  function renderUsersPage(archive) {
    const followers = archive.followers || [];
    const following = archive.following || [];
    const params = new URLSearchParams(window.location.search);
    let activeTab = params.get("tab") === "following" ? "following" : "followers";

    const grid = document.getElementById("users-directory-grid");
    const countLabel = document.getElementById("users-count");
    const heading = document.getElementById("users-heading");
    const searchInput = document.getElementById("users-search");
    const loadMoreBtn = document.getElementById("load-more-users");
    const tabFollowersCount = document.getElementById("users-tab-followers-count");
    const tabFollowingCount = document.getElementById("users-tab-following-count");

    if (tabFollowersCount) tabFollowersCount.textContent = formatNumber(followers.length);
    if (tabFollowingCount) tabFollowingCount.textContent = formatNumber(following.length);

    let filtered = [];
    let shown = 0;

    const appendUsers = () => {
      if (!grid) return;
      const batch = filtered.slice(shown, shown + USERS_PAGE_SIZE);
      grid.insertAdjacentHTML("beforeend", batch.map(buildUserCard).join(""));
      shown += batch.length;
      if (loadMoreBtn) {
        const rem = filtered.length - shown;
        if (rem <= 0) loadMoreBtn.hidden = true;
        else {
          loadMoreBtn.hidden = false;
          loadMoreBtn.textContent = `Load more (${formatNumber(rem)} remaining)`;
        }
      }
    };

    const refresh = () => {
      const source = activeTab === "following" ? following : followers;
      const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
      document.querySelectorAll("[data-users-tab]").forEach((btn) => {
        btn.classList.toggle("active", btn.getAttribute("data-users-tab") === activeTab);
      });
      if (heading) {
        heading.innerHTML =
          activeTab === "following"
            ? 'All <span class="accent-word">following</span>'
            : 'All <span class="accent-word">followers</span>';
      }

      filtered = source.filter((u) => {
        if (!q) return true;
        return `${u.username || ""} ${u.country || ""}`.toLowerCase().includes(q);
      });

      if (countLabel) {
        countLabel.textContent = `Showing ${formatNumber(filtered.length)} of ${formatNumber(source.length)} ${activeTab}`;
      }
      if (grid) grid.innerHTML = "";
      shown = 0;
      if (!filtered.length) {
        if (grid) grid.innerHTML = '<p class="muted">No matching users found.</p>';
        if (loadMoreBtn) loadMoreBtn.hidden = true;
        return;
      }
      appendUsers();
    };

    document.querySelectorAll("[data-users-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.getAttribute("data-users-tab") === "following" ? "following" : "followers";
        const url = new URL(window.location.href);
        url.searchParams.set("tab", activeTab);
        window.history.replaceState({}, "", url.toString());
        refresh();
      });
    });

    if (searchInput) searchInput.addEventListener("input", refresh);
    if (loadMoreBtn) loadMoreBtn.addEventListener("click", appendUsers);
    refresh();
  }

  /* ---------------- PROJECT DETAIL PAGE (project.html) ---------------- */
  function renderDetail(archive) {
    const projects = archive.projects || [];
    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("id");

    let index = projects.findIndex((p) => String(p.id) === String(requestedId));
    if (index === -1) index = 0;

    const project = projects[index];
    const container = document.getElementById("project-detail-root");
    if (!project || !container) {
      if (container) container.innerHTML = '<p class="muted">No projects available in this archive yet.</p>';
      return;
    }

    document.title = `${project.title} — 23ScratchMan Archive`;

    const stats = project.stats || {};
    const dates = project.dates || {};
    const remixes = Array.isArray(project.remixes) ? project.remixes : [];
    const comments = Array.isArray(project.comments) ? project.comments : [];
    const prevProject = index > 0 ? projects[index - 1] : null;
    const nextProject = index < projects.length - 1 ? projects[index + 1] : null;
    const scratchUrl = project.scratch_url || `https://scratch.mit.edu/projects/${project.id}/`;
    const turboUrl = project.turbowarp_embed_url || `https://turbowarp.org/${project.id}/embed`;
    const thumb = resolveThumb(project);
    const totalComments = comments.reduce((s, c) => s + 1 + (c.replies ? c.replies.length : 0), 0);

    const remixPreviewHtml = remixes.length
      ? remixes
          .slice(0, 3)
          .map(
            (r) => `
            <a class="remix-preview-item" href="${escapeHtml(r.scratch_url || `https://scratch.mit.edu/projects/${r.id}/`)}" target="_blank" rel="noopener noreferrer">
              <div style="min-width:0;">
                <div class="remix-preview-title">${escapeHtml(r.title)}</div>
                <div class="remix-preview-meta">by ${escapeHtml(r.author)} · ${escapeHtml(formatDate(r.shared || r.created))}</div>
              </div>
              <span style="color:var(--red); font-weight:700; flex-shrink:0;">↗</span>
            </a>`
          )
          .join("")
      : '<p class="muted" style="margin:0; font-size:13.5px;">No remixes recorded for this project.</p>';

    const modalRemixesHtml = remixes.length
      ? remixes
          .map(
            (r) => `
            <div class="remix-full-item">
              <div style="min-width:0; flex:1 1 220px;">
                <div style="font-weight:700; overflow-wrap:anywhere;">${escapeHtml(r.title)}</div>
                <div class="comment-date">
                  by ${escapeHtml(r.author)} · ${escapeHtml(formatDate(r.shared || r.created))}
                  · 👁 ${formatNumber(r.stats?.views)} · ❤ ${formatNumber(r.stats?.loves)}
                </div>
              </div>
              <a class="btn btn-outline btn-sm" href="${escapeHtml(r.scratch_url || `https://scratch.mit.edu/projects/${r.id}/`)}" target="_blank" rel="noopener noreferrer">Open remix ↗</a>
            </div>`
          )
          .join("")
      : '<p class="muted" style="margin:0;">No remixes recorded.</p>';

    container.innerHTML = `
      <div style="margin-bottom:18px; display:flex; flex-wrap:wrap; align-items:center; gap:10px;">
        <a class="btn btn-outline btn-sm" href="projects.html">← All projects</a>
        <a class="btn btn-outline btn-sm" href="index.html">Profile</a>
        <span class="eyebrow">Project #${escapeHtml(project.order || index + 1)} · ID ${escapeHtml(project.id)}</span>
      </div>

      <h1 class="h2-display" style="margin-bottom:8px; overflow-wrap:anywhere;">${escapeHtml(project.title)}</h1>
      <p class="muted" style="margin:0 0 24px; font-size:14.5px;">
        by <strong>${escapeHtml(project.author || "23ScratchMan")}</strong>
        · Shared ${escapeHtml(formatDate(dates.shared))}
        · Modified ${escapeHtml(formatDate(dates.modified))}
        · Created ${escapeHtml(formatDate(dates.created))}
      </p>

      <div class="detail-grid">
        <!-- LEFT COLUMN: 4:3 player + actions + paginated comments -->
        <div class="detail-main">
          <div class="player-card">
            <div class="player-stage" id="player-stage">
              <div class="player-cover">
                <img src="${escapeHtml(thumb)}" alt="${escapeHtml(project.title)}" />
                <div class="player-overlay">
                  <div style="font-family:var(--font-display); font-size:20px; font-weight:700;">Play via TurboWarp</div>
                  <div style="font-size:13px; max-width:340px; opacity:0.88;">Click to load the live embedded Scratch player. Thumbnail stays available offline.</div>
                  <button class="btn btn-primary" id="load-turbowarp-btn" type="button">▶ Load TurboWarp Player</button>
                </div>
              </div>
            </div>
            <div class="player-bar">
              <span class="muted" style="font-size:13px;">TurboWarp · <code>turbowarp.org/${escapeHtml(project.id)}</code></span>
              <div class="player-bar-actions">
                <a class="btn btn-outline btn-sm" href="https://turbowarp.org/${escapeHtml(project.id)}" target="_blank" rel="noopener noreferrer">TurboWarp ↗</a>
                <a class="btn btn-dark btn-sm" href="${escapeHtml(scratchUrl)}" target="_blank" rel="noopener noreferrer">Open on Scratch ↗</a>
              </div>
            </div>
          </div>

          <div class="prev-next-bar">
            ${
              prevProject
                ? `<a class="btn btn-outline btn-sm" href="project.html?id=${encodeURIComponent(prevProject.id)}">← ${escapeHtml(prevProject.title)}</a>`
                : `<span></span>`
            }
            ${
              nextProject
                ? `<a class="btn btn-primary btn-sm" href="project.html?id=${encodeURIComponent(nextProject.id)}">${escapeHtml(nextProject.title)} →</a>`
                : `<span></span>`
            }
          </div>

          <section style="display:flex; flex-direction:column; gap:14px; min-width:0;">
            <div class="section-header" style="margin-bottom:2px;">
              <div>
                <h2 class="h3-display">Project Comments</h2>
                <p class="muted" style="margin:4px 0 0; font-size:13.5px;">
                  ${formatNumber(comments.length)} top-level threads · ${formatNumber(totalComments)} total comments &amp; replies
                </p>
              </div>
            </div>
            <div class="comments-stack" id="project-comments-list"></div>
            <div style="text-align:center; margin-top:6px;">
              <button class="btn btn-dark" id="load-more-project-comments" type="button" hidden>Load more comments</button>
            </div>
          </section>
        </div>

        <!-- RIGHT COLUMN: Sticky 340px sidebar (never overlaps left column!) -->
        <aside class="detail-sidebar">
          <div class="info-card">
            <span class="sticker-badge">Stats</span>
            <div class="detail-stats">
              <div class="detail-stat"><strong>${formatNumber(stats.views)}</strong><span>Views</span></div>
              <div class="detail-stat"><strong>${formatNumber(stats.loves)}</strong><span>Loves</span></div>
              <div class="detail-stat"><strong>${formatNumber(stats.favorites)}</strong><span>Favorites</span></div>
              <div class="detail-stat"><strong>${formatNumber(stats.remixes)}</strong><span>Remixes</span></div>
            </div>
          </div>

          <div class="info-card">
            <span class="sticker-badge">Instructions</span>
            <div class="sidebar-scroll-body">
              <p class="bio-text">${escapeHtml(project.instructions || "No instructions provided.")}</p>
            </div>
          </div>

          <div class="info-card">
            <span class="sticker-badge">Notes &amp; Credits</span>
            <div class="sidebar-scroll-body">
              <p class="bio-text">${escapeHtml(project.notes_and_credits || "No notes or credits provided.")}</p>
            </div>
          </div>

          <div class="info-card">
            <span class="sticker-badge">Remixes (${formatNumber(remixes.length)})</span>
            <div class="remix-preview-list">${remixPreviewHtml}</div>
            ${
              remixes.length
                ? `<button class="btn btn-outline btn-sm btn-block" id="open-remixes-modal" type="button" style="margin-top:12px;">View all remixes (${formatNumber(remixes.length)})</button>`
                : ""
            }
          </div>
        </aside>
      </div>

      <!-- Remixes Modal -->
      <div class="modal-backdrop" id="remixes-modal" hidden role="dialog" aria-modal="true" aria-labelledby="remixes-modal-title">
        <div class="modal-panel">
          <div class="modal-header">
            <h3 class="h3-display" id="remixes-modal-title">All Remixes (${formatNumber(remixes.length)})</h3>
            <button class="btn btn-outline btn-sm" id="close-remixes-modal" type="button">Close ✕</button>
          </div>
          <div class="modal-body">${modalRemixesHtml}</div>
        </div>
      </div>
    `;

    // TurboWarp click-to-load
    const loadBtn = document.getElementById("load-turbowarp-btn");
    const stage = document.getElementById("player-stage");
    if (loadBtn && stage) {
      loadBtn.addEventListener("click", () => {
        stage.innerHTML = `<iframe src="${escapeHtml(turboUrl)}" title="${escapeHtml(project.title)} TurboWarp Player" allowtransparency="true" allowfullscreen></iframe>`;
      });
    }

    // Remixes modal open/close
    const modal = document.getElementById("remixes-modal");
    const openModalBtn = document.getElementById("open-remixes-modal");
    const closeModalBtn = document.getElementById("close-remixes-modal");
    if (modal && openModalBtn && closeModalBtn) {
      openModalBtn.addEventListener("click", () => { modal.hidden = false; });
      closeModalBtn.addEventListener("click", () => { modal.hidden = true; });
      modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) modal.hidden = true; });
    }

    // Paginated project comments (10 threads per batch)
    mountPaginatedComments({
      container: document.getElementById("project-comments-list"),
      button: document.getElementById("load-more-project-comments"),
      comments,
      ownerName: project.author || "23ScratchMan",
      pageSize: COMMENTS_PAGE_SIZE,
    });
  }

  /* ---------------- Random Project Button ---------------- */
  function initRandomProjectButtons(archive) {
    const projects = archive.projects || [];
    if (!projects.length) return;
    const params = new URLSearchParams(window.location.search);
    const currentId = PAGE === "detail" ? String(params.get("id") || "") : "";

    document.querySelectorAll("[data-random-project]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pool =
          projects.length > 1 && currentId
            ? projects.filter((p) => String(p.id) !== currentId)
            : projects;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        if (pick && pick.id != null) {
          window.location.href = `project.html?id=${encodeURIComponent(pick.id)}`;
        }
      });
    });
  }

  /* ---------------- Hall of Fame & Top Commenters ---------------- */
  function getProjectCommentTotal(p) {
    if (typeof p.comment_count_total === "number") return p.comment_count_total;
    const list = Array.isArray(p.comments) ? p.comments : [];
    return list.reduce((s, c) => s + 1 + (Array.isArray(c.replies) ? c.replies.length : 0), 0);
  }

  function renderHallOfFame(archive) {
    const careerEl = document.getElementById("career-stats-strip");
    const recordsEl = document.getElementById("records-grid");
    const boardEl = document.getElementById("top-commenters-list");
    if (!careerEl && !recordsEl && !boardEl) return;

    const projects = archive.projects || [];
    const profileComments = archive.profile_comments || [];
    const ownerName = String((archive.profile && archive.profile.username) || "23ScratchMan").toLowerCase();

    const totalLoves = projects.reduce((s, p) => s + (p.stats?.loves || 0), 0);
    const totalFavs = projects.reduce((s, p) => s + (p.stats?.favorites || 0), 0);
    const totalRemixes = projects.reduce((s, p) => s + (p.stats?.remixes || 0), 0);
    const totalProjComments = projects.reduce((s, p) => s + getProjectCommentTotal(p), 0);
    const totalProfComments = profileComments.reduce((s, c) => s + 1 + (Array.isArray(c.replies) ? c.replies.length : 0), 0);
    const totalCommentsAll = totalProjComments + totalProfComments;

    if (careerEl) {
      const pills = [
        { label: "Total Loves", value: formatNumber(totalLoves), icon: "❤" },
        { label: "Total Favourites", value: formatNumber(totalFavs), icon: "★" },
        { label: "Total Remixes", value: formatNumber(totalRemixes), icon: "↻" },
        { label: "Total Comments", value: formatNumber(totalCommentsAll), icon: "💬" },
      ];
      careerEl.innerHTML = pills
        .map(
          (item) => `
          <div class="career-pill reveal">
            <span class="career-pill-icon" aria-hidden="true">${item.icon}</span>
            <div>
              <div class="career-pill-value">${item.value}</div>
              <div class="career-pill-label">${item.label}</div>
            </div>
          </div>`
        )
        .join("");
    }

    if (recordsEl && projects.length) {
      const pickBest = (fn) =>
        projects.reduce((best, p) => (fn(p) > fn(best) ? p : best), projects[0]);

      const records = [
        { badge: "Most Viewed", project: pickBest((p) => p.stats?.views || 0), stat: (p) => `👁 ${formatNumber(p.stats?.views || 0)} views` },
        { badge: "Most Loved", project: pickBest((p) => p.stats?.loves || 0), stat: (p) => `❤ ${formatNumber(p.stats?.loves || 0)} loves` },
        { badge: "Most Remixed", project: pickBest((p) => p.stats?.remixes || 0), stat: (p) => `↻ ${formatNumber(p.stats?.remixes || 0)} remixes` },
        { badge: "Most Commented", project: pickBest((p) => getProjectCommentTotal(p)), stat: (p) => `💬 ${formatNumber(getProjectCommentTotal(p))} comments` },
      ];

      recordsEl.innerHTML = records
        .map(
          (rec) => `
          <a class="project-card record-card reveal" href="project.html?id=${encodeURIComponent(rec.project.id)}">
            <div class="project-thumb-wrap">
              <img src="${escapeHtml(resolveThumb(rec.project))}" alt="${escapeHtml(rec.project.title)}" loading="lazy" />
              <span class="project-order-badge">${escapeHtml(rec.badge)}</span>
            </div>
            <div class="project-card-body">
              <div class="project-title">${escapeHtml(rec.project.title)}</div>
              <div class="record-stat-highlight">${escapeHtml(rec.stat(rec.project))}</div>
            </div>
          </a>`
        )
        .join("");
    }

    if (boardEl) {
      const counts = new Map();
      const tally = (entry) => {
        const author = String(entry?.author || "").trim();
        if (!author) return;
        const key = author.toLowerCase();
        if (key === ownerName || key === "unknown") return;
        const existing = counts.get(key) || {
          username: author,
          count: 0,
          avatar_local: null,
          avatar_url: null,
        };
        existing.count += 1;
        if (!existing.avatar_local && entry.avatar_local) existing.avatar_local = entry.avatar_local;
        if (!existing.avatar_url && entry.avatar_url) existing.avatar_url = entry.avatar_url;
        counts.set(key, existing);
      };

      projects.forEach((p) => {
        (p.comments || []).forEach((c) => {
          tally(c);
          (c.replies || []).forEach(tally);
        });
      });
      profileComments.forEach((c) => {
        tally(c);
        (c.replies || []).forEach(tally);
      });

      const top = Array.from(counts.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 6);

      boardEl.innerHTML = top.length
        ? top
            .map(
              (u, i) => `
              <a class="leaderboard-item" href="https://scratch.mit.edu/users/${encodeURIComponent(u.username)}/" target="_blank" rel="noopener noreferrer">
                <span class="rank-badge">#${i + 1}</span>
                ${renderAvatar(u.username, u.avatar_local, u.avatar_url, false, true)}
                <div class="user-card-info" style="flex:1;">
                  <div class="user-card-name">${escapeHtml(u.username)}</div>
                  <div class="user-card-sub">${formatNumber(u.count)} comment${u.count === 1 ? "" : "s"}</div>
                </div>
              </a>`
            )
            .join("")
        : '<p class="muted" style="margin:0;">No commenter data available yet.</p>';
    }
  }

  /* ---------------- 2016–2021 Era Timeline (Pure HTML/CSS) ---------------- */
  function renderEraTimeline(archive) {
    const chartEl = document.getElementById("era-chart");
    if (!chartEl) return;
    const projects = archive.projects || [];
    const byYear = new Map();

    // Seed baseline 2016–2021 so the full era always renders cleanly
    for (let y = 2016; y <= 2021; y++) {
      byYear.set(y, { year: y, projects: 0, views: 0 });
    }

    projects.forEach((p) => {
      const rawDate = (p.dates && (p.dates.shared || p.dates.created)) || (p.history && p.history.shared) || "";
      const d = new Date(rawDate);
      if (Number.isNaN(d.getTime())) return;
      const y = d.getFullYear();
      const bucket = byYear.get(y) || { year: y, projects: 0, views: 0 };
      bucket.projects += 1;
      bucket.views += p.stats?.views || 0;
      byYear.set(y, bucket);
    });

    const rows = Array.from(byYear.values()).sort((a, b) => a.year - b.year);
    let metric = "projects";

    const draw = () => {
      const maxVal = Math.max(1, ...rows.map((r) => r[metric]));
      chartEl.innerHTML = rows
        .map((r) => {
          const val = r[metric];
          const pct = Math.max(val > 0 ? 6 : 2, Math.round((val / maxVal) * 100));
          const label = metric === "views" ? `${formatNumber(val)} views` : `${formatNumber(val)} project${val === 1 ? "" : "s"}`;
          const compact = metric === "views"
            ? (val >= 1000000 ? (val / 1000000).toFixed(1) + "M" : val >= 1000 ? Math.round(val / 1000) + "k" : String(val))
            : String(val);
          return `
            <a class="era-col" href="projects.html?year=${r.year}" title="${r.year}: ${escapeHtml(label)} (click to filter)">
              <span class="era-val">${escapeHtml(compact)}</span>
              <span class="era-bar-wrap">
                <span class="era-bar" style="height:${pct}%;"></span>
              </span>
              <span class="era-year">${r.year}</span>
              <span class="era-tooltip">${escapeHtml(label)}</span>
            </a>`;
        })
        .join("");
    };

    draw();
    document.querySelectorAll("[data-era-metric]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-era-metric]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        metric = btn.getAttribute("data-era-metric") === "views" ? "views" : "projects";
        draw();
      });
    });
  }

  /* ---------------- Boot ---------------- */
  async function boot() {
    initNavbar();
    try {
      const archive = await loadArchiveData();
      CREATOR_AVATAR_CANDIDATES = buildProfileAvatarCandidates(archive.profile || {});
      applyCreatorNavbarAvatar();
      renderFooterTimestamp(archive);
      initRandomProjectButtons(archive);
      renderSampleBanner(archive);
      if (PAGE === "home") renderHome(archive);
      else if (PAGE === "catalog") renderCatalog(archive);
      else if (PAGE === "users") renderUsersPage(archive);
      else if (PAGE === "detail") renderDetail(archive);
    } catch (err) {
      console.error(err);
      const target = document.querySelector("main");
      if (target) {
        target.insertAdjacentHTML(
          "afterbegin",
          `<div class="container" style="padding:24px 0;"><div class="info-card"><strong>Could not load archive data.</strong> Ensure <code>data/archive-data.js</code> or <code>data/archive.json</code> is present.</div></div>`
        );
      }
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
