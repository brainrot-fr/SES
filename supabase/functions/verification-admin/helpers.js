const VERIFICATION_REASONS = new Set([
  "photo_unclear",
  "paper_text_wrong",
  "gender_mismatch",
  "other",
]);

export function isAllowedVerificationReason(reason) {
  return typeof reason === "string" && VERIFICATION_REASONS.has(reason);
}

export function profileGenderForAdmin(adminGender) {
  if (adminGender === "girl") return "female";
  if (adminGender === "boy") return "male";
  return null;
}

export function groupReportsByPost(reports, posts) {
  const postsById = new Map(posts.map((post) => [post.id, post]));
  const groups = new Map();

  for (const report of reports) {
    const post = postsById.get(report.post_id);
    if (!post) continue;

    let group = groups.get(post.id);
    if (!group) {
      group = {
        post_id: post.id,
        report_count: 0,
        reasons: [],
        body: post.body,
        media_url: post.media_url,
      };
      groups.set(post.id, group);
    }

    group.report_count++;
    group.reasons.push(report.reason);
  }

  return [...groups.values()];
}
