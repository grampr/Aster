import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Permission } from "../chat/permissions";
import { GuildSettingsDialog } from "./GuildDialogs";
import { ThreadListDialog } from "./MemberAndSearchDialogs";

describe("chat header actions", () => {
  it("only shows the invite section in the invite-only dialog", () => {
    const markup = renderToStaticMarkup(<GuildSettingsDialog
      inviteOnly guildName="Aster" permissions={Permission.CREATE_INVITE | Permission.MANAGE_CHANNELS} isOwner={false} categories={[]}
      onCreateChannel={async () => undefined} onCreateInvite={async () => { throw new Error("not submitted"); }}
      onListInvites={async () => []} onRevokeInvite={async () => undefined} onLeave={async () => undefined} onClose={() => undefined}
    />);
    expect(markup).toContain("招待コードを作成");
    expect(markup).toContain('value="2" selected=""');
    expect(markup).not.toContain("チャンネルを作成");
    expect(markup).not.toContain("コミュニティから退出");
  });

  it("only offers thread creation when workspace permissions provide the action", () => {
    const props = {channelId:"general", channelLabel:"雑談", onList:async () => [], onOpen:() => undefined, onClose:() => undefined};
    const readOnly = renderToStaticMarkup(<ThreadListDialog {...props} />);
    expect(readOnly).toContain("スレッドを読み込み中");
    expect(readOnly).not.toContain("スレッドを作成");
    expect(renderToStaticMarkup(<ThreadListDialog {...props} onCreate={() => undefined} />)).toContain("スレッドを作成");
  });
});
