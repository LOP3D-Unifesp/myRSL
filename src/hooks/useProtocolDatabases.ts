import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { protocolKeys, articleKeys } from "@/lib/article-query-keys";
import {
  fetchProtocolDatabases,
  fetchProtocolDatabaseFiles,
  deleteProtocolDatabaseFile,
} from "@/lib/protocol";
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
      void qc.invalidateQueries({ queryKey: articleKeys.all(userId) });
    },
  });
}

export function useDeleteProtocolDatabaseFile(databaseId: string) {
  const userId = useAuthUserId();
  const qc = useQueryClient();
  return useMutation<void, Error, { id: string; storagePath: string }>({
    mutationFn: ({ id, storagePath }) => deleteProtocolDatabaseFile(id, storagePath),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: protocolKeys.databaseFiles(userId, databaseId) });
    },
  });
}
