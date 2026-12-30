# Todos

<!-- next-id: 2 -->

## Inbox
1. [ ] Windows 实机验证三件事（需要有 Windows 实机的环境，本机是 Linux 做不了）：代码已经写了但没在真机上跑过，见 docs/dev/verification.md 的「还没覆盖」。要验的是：保留设备名 CON、NUL、COM1 等上传后能被改名保存；被占用或只读文件删除时给出可读错误而不是崩；时间轴片段很多时 ffmpeg 命令行超过 32767 字符仍能导出。把机器、版本、步骤和结果记回 docs/dev/verification.md。
