-- Match the public team badge bucket to the upload limits enforced by the client.
-- No objects existed in this bucket when this restriction was applied.
update storage.buckets
set file_size_limit=2097152,
    allowed_mime_types=array['image/png','image/jpeg','image/webp']
where id='team-badges';
