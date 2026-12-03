-- Track which import file created each screening record.
-- Allows "delete file + records" to remove only unclassified records from that file,
-- preserving accepted/rejected decisions.
ALTER TABLE screening_records
  ADD COLUMN source_file_id uuid REFERENCES protocol_database_files(id) ON DELETE SET NULL;
