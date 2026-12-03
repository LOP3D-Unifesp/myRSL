import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { protocolKeys, screeningKeys } from "@/lib/article-query-keys";
import {
  fetchProtocolDatabases,
  fetchProtocolDatabaseFiles,
  deleteProtocolDatabaseFile,
} from "@/lib/protocol";
import { enrichScreeningRecords } from "@/lib/screening";
import { importProtocolFile, type ImportResult } from "@/lib/import-protocol-file";
import { useAuthUserId } from "@/contexts/auth-user-id";

export function useProtocolDatabases() {
  const userId = useAuthUserId();
  return useQuery({
    queryKey: protocolKeys.databases(userId),
    queryFn: fetchProtocolDatabases,
    enabled: Boolean(userId),
  });
}

export function useProtocolDatabaseFiles(databaseId: string | null) {
  const userId = useAuthUserId();
  return useQuery({
    queryKey: protocolKeys.databaseFiles(userId, databaseId ?? ""),
    queryFn: () => fetchProtocolDatabaseFiles(databaseId!),
    enabled: Boolean(userId) && Boolean(databaseId),
  });
}

export function useImportProtocolFile(databaseId: string, databaseName: string) {
  const userId = useAuthUserId();
  const qc = useQueryClient();
  return useMutation<ImportResult, Error, File>({
    mutationFn: (file: File) => importProtocolFile(file, databaseId, databaseName),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: protocolKeys.databaseFiles(userId, databaseId) });
      void qc.invalidateQueries({ queryKey: protocolKeys.databases(userId) });
      void qc.invalidateQueries({ queryKey: screeningKeys.records(userId) });
      // Best effort: fill citation counts from OpenAlex without blocking the import feedback.
      void enrichScreeningRecords()
        .then(() => qc.invalidateQueries({ queryKey: screeningKeys.records(userId) }))
        .catch(() => undefined);
    },
  });
}

export function useDeleteProtocolDatabaseFile(databaseId: string) {
  const userId = useAuthUserId();
  const qc = useQueryClient();
  return useMutation<number | null, Error, { id: string; storagePath: string; deleteRecords?: boolean }>({
    mutationFn: ({ id, storagePath, deleteRecords }) => deleteProtocolDatabaseFile(id, storagePath, deleteRecords),
    onSuccess: (_, { deleteRecords }) => {
      void qc.invalidateQueries({ queryKey: protocolKeys.databaseFiles(userId, databaseId) });
      void qc.invalidateQueries({ queryKey: protocolKeys.databases(userId) });
      if (deleteRecords) {
        void qc.invalidateQueries({ queryKey: screeningKeys.records(userId) });
      }
    },
  });
}
