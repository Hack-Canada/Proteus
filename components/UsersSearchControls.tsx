import { UserSearch } from "@/components/search/UserSearch";
import DownloadOptions from "@/components/DownloadOptions";
import { GrantAcceptanceButton } from "@/components/users/GrantAcceptanceDialog";

export const UsersSearchControls = () => {
  return (
    <section aria-label="Search and Download Controls">
      <div className="flex items-start gap-8 max-2xl:flex-col-reverse">
        <div className="w-full min-w-0 flex-1">
          <UserSearch />
        </div>
        <div className="flex w-full shrink-0 flex-col gap-8 2xl:w-[26rem]">
          <GrantAcceptanceButton />
          <DownloadOptions entity="users" className="w-full" />
        </div>
      </div>
    </section>
  );
};
