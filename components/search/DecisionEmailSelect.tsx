"use client";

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
  { value: "yes", label: "Sent" },
  { value: "no", label: "Not sent" },
] as const;

export const DecisionEmailSelect = ({ form }: { form: UseFormReturn<any> }) => {
  return (
    <FormField
      control={form.control}
      name="decisionEmail"
      render={({ field }) => (
        <FormItem className="w-full sm:col-span-2 lg:col-span-1">
          <FormLabel className="text-sm font-medium text-muted-foreground">
            Decision email
          </FormLabel>
          <FormControl>
            <Select
              {...field}
              onValueChange={field.onChange}
              defaultValue="all"
            >
              <SelectTrigger>
                <SelectValue placeholder="Decision email" />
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
