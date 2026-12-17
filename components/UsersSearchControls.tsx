import { UserSearch } from "@/components/search/UserSearch";
import DownloadOptions from "@/components/DownloadOptions";
import { GrantAcceptanceButton } from "@/components/users/GrantAcceptanceDialog";

export const UsersSearchControls = () => {
  return (
    <section aria-label="Search and Download Controls">
      <div className="flex items-start justify-between gap-8 max-2xl:flex-col-reverse">
        <div className="w-full flex-1">
          <UserSearch />
        </div>
        <div className="flex w-full shrink-0 items-start gap-3 lg:w-auto">
          <GrantAcceptanceButton />
          <DownloadOptions entity="users" />
        </div>
      </div>
    </section>
  );
};
