"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UseFormReturn } from "react-hook-form";

const OPTIONS = [
  { value: "all", label: "Any" },
  { value: "yes", label: "Verified" },
  { value: "no", label: "Not verified" },
] as const;

export const EmailVerifiedSelect = ({
  form,
}: {
  form: UseFormReturn<any>;
}) => {
  return (
    <FormField
      control={form.control}
      name="emailVerified"
      render={({ field }) => (
        <FormItem className="w-full sm:col-span-2 lg:col-span-1">
          <FormLabel className="text-sm font-medium text-muted-foreground">
            Email verified
          </FormLabel>
          <FormControl>
            <Select
              {...field}
              onValueChange={field.onChange}
              defaultValue="all"
            >
              <SelectTrigger>
                <SelectValue placeholder="Email verified" />
              </SelectTrigger>
              <SelectContent>
                {OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormControl>
        </FormItem>
      )}
    />
  );
};

export function EmailVerifiedFilter({ className }: { className?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const value = searchParams.get("verified") ?? "all";

  return (
    <Select
      value={value === "yes" || value === "no" ? value : "all"}
      onValueChange={(next) => {
        const params = new URLSearchParams(searchParams.toString());
        if (next === "all") params.delete("verified");
        else params.set("verified", next);
        params.set("page", "1");
        router.push(`?${params.toString()}`);
      }}
    >
      <SelectTrigger className={className ?? "w-[160px]"}>
        <SelectValue placeholder="Email verified" />
      </SelectTrigger>
      <SelectContent>
        {OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.value === "all" ? "Email: any" : `Email: ${option.label.toLowerCase()}`}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
