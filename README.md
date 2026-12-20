# dotfiles
dotfiles for work.

Personal setup lives in a separate GitLab repo. The two are not mirrored, so shared configs
(ghostty, lazygit, starship) can drift between them.

## Terminal tools

```bash
mkdir -p ~/.config/ghostty ~/.config/lazygit
ln -sf ~/dotfiles/work/.config/ghostty/config ~/.config/ghostty/config
ln -sf ~/dotfiles/work/.config/lazygit/config.yml ~/.config/lazygit/config.yml
ln -sf ~/dotfiles/work/.config/starship.toml ~/.config/starship.toml
```

## Claude Code status line

`work/statusline-command.sh` shows path, model, and context usage.

```bash
ln -sf ~/dotfiles/work/statusline-command.sh ~/.claude/statusline-command.sh
```

The `~/.claude/settings.json` entry that wires it up:

```json
"statusLine": {
  "type": "command",
  "command": "bash ~/.claude/statusline-command.sh"
}
```
