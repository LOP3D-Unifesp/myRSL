import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import ConfirmDeleteDialog from "@/components/ConfirmDeleteDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuthUserId } from "@/contexts/auth-user-id";
import { reviewsQueryKey, useCurrentReview } from "@/contexts/current-review";
import {
  addReviewMember,
  createReview,
  enableDualScreening,
  fetchReviewMembers,
  removeReviewMember,
  renameReview,
  setAdjudicator,
  setReviewerSlot,
  type ReviewMember,
} from "@/lib/reviews";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const MembersTab = () => {
  const userId = useAuthUserId();
  const { review, selectReview } = useCurrentReview();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [name, setName] = useState(review.name);
  const isOwner = review.role === "owner";
  const queryKey = ["review-members", review.id] as const;

  const { data: members = [] } = useQuery({ queryKey, queryFn: () => fetchReviewMembers(review.id) });

  const addMutation = useMutation({
    mutationFn: () => addReviewMember(review.id, email),
    onSuccess: () => {
      setEmail("");
      queryClient.invalidateQueries({ queryKey });
      toast.success("Member added.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not add this member."),
  });

  const renameMutation = useMutation({
    mutationFn: () => renameReview(review.id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewsQueryKey(userId) });
      toast.success("Review renamed.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not rename the review."),
  });

  const slotMutation = useMutation({
    // A person is either a reviewer or the adjudicator, so the other role is cleared first.
    mutationFn: async ({ member, value }: { member: ReviewMember; value: string }) => {
      if (value === "adjudicator") {
        if (member.reviewer_slot) await setReviewerSlot(review.id, member.user_id, null);
        await setAdjudicator(review.id, member.user_id, true);
        return;
      }
      if (member.is_adjudicator) await setAdjudicator(review.id, member.user_id, false);
      await setReviewerSlot(review.id, member.user_id, value === "none" ? null : (Number(value) as 1 | 2));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.success("Reviewer updated.");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Could not update the reviewer."),
  });

  const dualMutation = useMutation({
    mutationFn: () => enableDualScreening(review.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reviewsQueryKey(userId) });
      toast.success("Dual screening is on.");
    },
    onError: (error) => toast.error((error as { message?: string }).message ?? "Could not turn on dual screening."),
  });

  const createMutation = useMutation({
    mutationFn: () => createReview(newName),
    onSuccess: async (id) => {
      setNewName("");
      await queryClient.invalidateQueries({ queryKey: reviewsQueryKey(userId) });
      selectReview(id);
      toast.success("Review created. You are now working in it.");
    },
    onError: (error) => toast.error((error as { message?: string }).message ?? "Could not create the review."),
  });

  const removeMutation = useMutation({
    mutationFn: (memberId: string) => removeReviewMember(review.id, memberId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey });
      toast.success("Member removed.");
    },
    onError: () => toast.error("Could not remove this member."),
  });

  return (
    <div className="space-y-4">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() && name.trim() !== review.name) renameMutation.mutate();
        }}
      >
        <div className="flex-1 space-y-2">
          <Label htmlFor="review-name">Review name</Label>
          <Input id="review-name" value={name} disabled={!isOwner} onChange={(e) => setName(e.target.value)} />
        </div>
        {isOwner ? (
          <Button type="submit" variant="outline" disabled={!name.trim() || name.trim() === review.name || renameMutation.isPending}>
            Rename
          </Button>
        ) : null}
      </form>

      <p className="text-sm text-muted-foreground">
        Everyone listed here can see and edit the articles and protocol of <strong>{review.name}</strong>. Reviewer 1 completes Peer 1 and QA P1, Reviewer 2 completes Peer 2 and QA P2, and each fills an independent QA. Only owners can add or remove people, assign reviewers and delete articles.
      </p>

      <div className="space-y-2 rounded-lg border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium">Dual independent screening</p>
          {review.dualScreening ? (
            <Badge>On</Badge>
          ) : isOwner ? (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm" disabled={dualMutation.isPending}>Turn on</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Turn on dual screening for {review.name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Use it in a review that has no screening decisions yet. Once the first decision is saved it cannot be turned off.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={() => dualMutation.mutate()}>Turn on</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          ) : (
            <Badge variant="secondary">Off</Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Reviewer 1 and Reviewer 2 screen titles/abstracts and then full texts without seeing each other's decision until both have decided. The adjudicator settles disagreements.
        </p>
      </div>

      {isOwner ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (email.trim()) addMutation.mutate();
          }}
        >
          <Input type="email" placeholder="E-mail of an existing account" aria-label="Member e-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" disabled={!email.trim() || addMutation.isPending}>
            <UserPlus className="mr-1 h-4 w-4" />Add
          </Button>
        </form>
      ) : null}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>E-mail</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Reviewer</TableHead>
            <TableHead className="w-16" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {members.map((member) => (
            <TableRow key={member.user_id}>
              <TableCell className="font-medium">{member.full_name || "-"}</TableCell>
              <TableCell>{member.email}</TableCell>
              <TableCell><Badge variant={member.role === "owner" ? "default" : "secondary"}>{member.role}</Badge></TableCell>
              <TableCell>
                {isOwner ? (
                  <Select
                    value={member.is_adjudicator ? "adjudicator" : member.reviewer_slot ? String(member.reviewer_slot) : "none"}
                    onValueChange={(value) => slotMutation.mutate({ member, value })}
                  >
                    <SelectTrigger className="h-8 w-36" aria-label={`Reviewer for ${member.email}`}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Not a reviewer</SelectItem>
                      <SelectItem value="1">Reviewer 1</SelectItem>
                      <SelectItem value="2">Reviewer 2</SelectItem>
                      <SelectItem value="adjudicator">Adjudicator</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <span>{member.is_adjudicator ? "Adjudicator" : member.reviewer_slot ? `Reviewer ${member.reviewer_slot}` : "-"}</span>
                )}
              </TableCell>
              <TableCell>
                {isOwner && member.user_id !== userId ? (
                  <ConfirmDeleteDialog
                    title={`Remove ${member.email}?`}
                    description="This person loses access to the review."
                    confirmLabel="Remove"
                    onConfirm={() => removeMutation.mutate(member.user_id)}
                  >
                    <Button variant="ghost" size="icon" aria-label={`Remove ${member.email}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </ConfirmDeleteDialog>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <form
        className="flex items-end gap-2 border-t pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (newName.trim()) createMutation.mutate();
        }}
      >
        <div className="flex-1 space-y-2">
          <Label htmlFor="new-review-name">Start another review</Label>
          <Input id="new-review-name" placeholder="Name of the new review" value={newName} onChange={(e) => setNewName(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" disabled={!newName.trim() || createMutation.isPending}>Create review</Button>
      </form>
    </div>
  );
};

export default MembersTab;
