# 厂商提示信息采集与对齐

> 采集对象：MSOP 微服务公共平台（厂商环境 `http://172.16.209.170/gaop`）  
> 采集时间：2026-12-06  
> 采集方式：登录页与生产包静态分析（不依赖逐个手动触发）。

## 一、采集口径与来源

厂商的前端提示文案分两层，本清单把两层都收了：

| 来源 | 位置 | 数量 | 用途 |
|---|---|---:|---|
| 前端内置字典 | `umi.90261dc5.js` 的 zh-CN messages 对象 | 1787 条 | UI 文案、Toast/Notification、表单校验、按钮与表头 |
| 后端语言包 | `/api/gaop/v1/lang/detail?lang=zh_CN&version=default` | 961 条 | 服务端错误/成功提示（接口 `msg` 的主要来源） |

原始数据已随仓库保存：

- `docs/vendor/vendor-ui-messages.json`：前端 1787 条 `KEY -> 中文` 字典；
- `docs/vendor/vendor-backend-lang.json`：后端 961 条 `textKey/module/content` 语言包；
- `docs/vendor-backend-prompts.md`：后端 961 条提示按前缀分组，便于检索。

> 说明：厂商页面里的成功/失败提示绝大多数是 `notification.xxx({ message: formatMessage({id: KEY}) })`，
> 接口失败则直接展示后端信封里的 `msg`。所以「对齐」既要对 UI 字典，也要保证错误场景优先展示后端 `msg`。

## 二、厂商通知（Notification）规范（实测）

在 1440×900 下对厂商登录失败提示做了 DOM/计算样式测量：

| 项 | 厂商值 |
|---|---|
| 位置 | 右上角，距上/右各 24px（`topRight`） |
| 宽度 | 384px |
| 背景 | 白色 `#fff`（浅色主题） |
| 圆角 | 0 |
| 阴影 | `0 3px 6px -4px rgba(0,0,0,.12), 0 6px 16px rgba(0,0,0,.08), 0 9px 28px 8px rgba(0,0,0,.05)` |
| 内边距 | 16px 24px |
| 图标 | 22px 线性图标：成功绿、失败红、警告黄、信息蓝 |
| 主文案 | 16px / 24px 行高，`rgba(0,0,0,.85)` |
| 辅助文案 | 14px / 22px，次级灰 |
| 关闭 | 右上角 `×`，14px |
| 时长 | 4.5s（antd notification 默认） |
| 动画 | 从右侧滑入（slide-right） |

![厂商右上角 notification（登录失败）](vendor/evidence/vendor-notification-error.png)

厂商全部 138 条通知文案如下（按类型分组）。

### 成功（65）

| Key | 厂商文案 | 出现位置 |
|---|---|---|
| `RESTORE_IMAGE_SUCCESS` | { name }上传成功，正在解析入库，您可以在上传记录中查看进度 | `p__mirror__list.3e731c5d.async.js` |
| `RESTORE_IMAGE_SUCCESS_SINGLE` | 上传成功，正在解析入库，您可以在上传记录中查看进度 | `p__mirror__list.3e731c5d.async.js` |
| `SAVE_SUCCESS` | 保存成功 | `p__software.0414263d.async.js` |
| `SAVE_NODE_PORT_SUCCESS` | 保存节点端口设置成功 | `5328.da219808.async.js` |
| `SAVE_ASSIST_SETING_SUCCESS` | 保存辅助设置成功 | `5328.da219808.async.js` |
| `SAVE_RESOURCE_CONFIG_SUCCESS` | 保存配置成功 | `5328.da219808.async.js` |
| `CHANGE_SUCCESS` | 修改成功 | `p__user__user-setting.2fb4ce6c.async.js` |
| `MESSAGE_EDIT_SUCCESS_TEXT` | 修改成功！ | `p__software.0414263d.async.js` |
| `EDIT_CONFIGMAP_FILE_SUCCESS` | 修改配置文件成功 | `p__ServiceConfig.75c4138f.async.js` |
| `STOP_USE_SUCCESS` | 停用成功 | `p__ResourceAlert.75b15056.async.js` |
| `HEALTH_CHECK_EDIT_SUCCESS` | 健康检查配置修改成功 | `5328.da219808.async.js` |
| `CLOSE_AUTH_VALIDATE_SUCCESS` | 关闭权限校验成功 | `p__software.0414263d.async.js` |
| `CREATE_SUCCESS` | 创建成功 | `p__VipManage.1b0440fa.async.js` |
| `CREATE_SERVICE_SUCCESS` | 创建服务成功 | `p__ServiceManage.1f5aedf9.async.js` |
| `DELETE_SUCCESS` | 删除成功 | `p__software.0414263d.async.js` |
| `MESSAGE_DELETE_SUCCESS_TEXT` | 删除成功！ | `p__whiteList.569f37f2.async.js` |
| `DELETE_CONFIGMAP_FILE_SUCCESS` | 删除配置文件成功 | `p__ServiceConfig.75c4138f.async.js` |
| `LOAD_SUCCESS` | 加载成功 | `5328.da219808.async.js` |
| `CANCEL_SUCCESS` | 取消成功 | `p__ServiceStartup.2e64f969.async.js` |
| `CANCEL_AUTH_SUCCESS` | 取消授权成功 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `SYNC_DATA_IN_PROCESS` | 同步已开始... | `p__DataSync__components__SyncData.d4bc3859.async.js` |
| `SYNC_SUCCESS` | 同步成功 | `p__DataSync__components__SyncData.d4bc3859.async.js` |
| `BACKUP_MYSQL_DATA_SUCCESS` | 备份业务数据成功 | `p__DataBackup.943b663b.async.js` |
| `BACKUP_DATA_SUCCESS` | 备份数据成功 | `p__DataBackup.943b663b.async.js` |
| `BACKUP_SERVICE_MIRROR_SUCCESS` | 备份服务镜像成功 | `p__DataBackup.943b663b.async.js` |
| `SUB_ROLE_DELETE_SUCCESS` | 子角色删除成功 | `p__user__subRoleManage.770683e0.async.js` |
| `IMPORT_SUCCESS` | 导入成功 | `p__ServiceManage.1f5aedf9.async.js` |
| `LOG_EXPORT_SUCCESS` | 导出成功 | `umi.js` |
| `CANCEL_BACKUP_SUCCESS` | 已成功取消一键备份！ | `p__DataBackup.943b663b.async.js` |
| `APPLICATION_RESTARTING` | 应用正在重启中... | `p__software.0414263d.async.js` |
| `EXCUTE_SUCCESS` | 执行成功 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `AUTH_SUCCESS` | 授权成功 | `p__user__login__index.b79c8792.async.js` |
| `MESSAGE_PLATFORM_AUTH_SUCCESS` | 授权成功且将会在页面自动刷新后生效！ | `layouts__index.b7ecae5b.async.js` |
| `LOG_OPERAT_SUCCESS` | 操作成功 | `umi.js` |
| `OPERATION_SUCCESS` | 操作成功 | `p__user__user-setting.2fb4ce6c.async.js` |
| `UPLOAD_SUCCESS` | 数据上传成功，正在解析导入数据 | `p__DataBackup.943b663b.async.js` |
| `DATA_EXPORT_SUCCESS` | 数据备份导出成功 | `p__DataBackup.943b663b.async.js` |
| `BUSINESS_DATA_BACKUP_SUCCESS` | 数据备份成功 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `MODAL_ADD_GROUP_SUCCESS_MESSAGE` | 新增仓库组成功 | `layouts__Sider.dd35a572.async.js` |
| `ADD_ROLE_SUCCESS` | 新增席位成功！ | `p__role.dbefd949.async.js` |
| `CREATED_SUCCESS` | 新增成功！ | `p__software.0414263d.async.js` |
| `ADD_WHITE_LIST_SUCCESS` | 新增白名单成功 | `p__whiteList.569f37f2.async.js` |
| `ADD_CONFIGMAP_FILE_SUCCESS` | 新增配置文件成功 | `p__ServiceConfig.75c4138f.async.js` |
| `ADD_CONFIGMAP_SUCCESS` | 新增配置组成功 | `p__ServiceConfig.75c4138f.async.js` |
| `MAPPING_SUCCESS` | 映射成功！ | `p__software.0414263d.async.js` |
| `EDIT_ACCESS_METHOD_SUCCESS` | 映射端口修改成功,同步服务关联应用配置信息成功 | `5328.da219808.async.js` |
| `UPDATE_SUCCESS` | 更新成功 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `MESSAGE_STOP_HOST_SUCCESS` | 正在关闭服务器节点，请稍等 | `p__operate__home__index.6a1b84d4.async.js` |
| `APPLICATION_DOWNLOADING` | 正在开始下载，请稍等 | `p__software.0414263d.async.js` |
| `EXCUTEING` | 正在执行中 | `p__ContinuousIntegration.128c1b7b.async.js` |
| `MESSAGE_RESTART_HOST_SUCCESS` | 正在重启服务器节点，请稍等 | `p__SystemOverview.11c04440.async.js` |
| `ADD_SUCCESS` | 添加成功 | `p__ResourceAlert.75b15056.async.js` |
| `SUCCESSFULLY_ADDED_NODE` | 添加节点成功 | `p__SystemOverview.11c04440.async.js` |
| `CONFIRM_RESET_SUCCESS_TEXT` | 清除成功！ | `layouts__index.b7ecae5b.async.js` |
| `VERSION_CHANGE_SUCCESS` | 版本切换成功 | `5328.da219808.async.js` |
| `USER_DELETE_SUCCESS` | 用户删除成功 | `p__user__user-setting.2fb4ce6c.async.js` |
| `UNIFY_CLUSTER_ETCD_SUCCESS` | 统一集群Etcd成功 | `layouts__index.b7ecae5b.async.js` |
| `NODE_SELECTOR_SUCCESS` | 节点调度成功 | `5328.da219808.async.js` |
| `DISASSOCIATE_SUCCESS` | 解除关联成功！ | `p__role.dbefd949.async.js` |
| `SET_SUCCESS` | 设置成功 | `p__software.0414263d.async.js` |
| `RESOURCE_CONFIG_SUCCESS` | 资源配置修改成功 | `5328.da219808.async.js` |
| `CONNECT_SUCCESS` | 连接成功 | `p__DataSync__components__SyncData.d4bc3859.async.js` |
| `CONNECTION_SUCCESSFUL` | 连接成功 | `p__SystemOverview.11c04440.async.js` |
| `LOGOUT_SUCCESS` | 退出成功! | `p__operate__home__index.6a1b84d4.async.js` |
| `RESET_DATA_SUCCESS` | 重置数据成功 | `p__DataBackup.943b663b.async.js` |

### 错误（47）

| Key | 厂商文案 | 出现位置 |
|---|---|---|
| `RESTORE_IMAGE_ERROR` | { name }解析失败，您可以在镜像管理-镜像仓库-上传记录中查看进度 | `p__DataBackup.943b663b.async.js` |
| `UPLOAD_PICTURE_ERROR` | 上传失败，请重新上传 | `p__software.0414263d.async.js` |
| `LOG_DOWNLOAD_ERROR` | 下载失败，状态码 | `umi.js` |
| `NOT_SUPPORT_FILE_TYPE` | 不支持的文件类型 | `p__user__user-setting.2fb4ce6c.async.js` |
| `MESSAGE_EDIT_FAILED_TEXT` | 修改失败... | `p__SystemOverview.11c04440.async.js` |
| `CHANGE_FAILED` | 修改失败！ | `3594.643edb1d.async.js` |
| `CONTENT_NOT_EMPTY` | 内容不能为空 | `p__DeployMent__components__DeploymentViewer.190c97ce.async.js` |
| `CANCEL_EXCUTE` | 取消执行 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `CANCEL_AUTH_FAILED` | 取消授权失败 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `CANCEL_UPDATE` | 取消更新 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `SYNC_FAILED` | 同步失败 | `p__DataSync__components__SyncData.d4bc3859.async.js` |
| `BACKUP_DATA_FAILED` | 备份失败 | `p__DataBackup.943b663b.async.js` |
| `REAL_TIME_LOG_CONNECT_FAILED` | 实时日志连接失败 | `p__SystemServiceManage__components__SystemServiceDetail.ecb1dba6.async.js` |
| `IMPORT_FAILED` | 导入失败 | `3594.643edb1d.async.js` |
| `EXPORT_FAILED` | 导出失败 | `p__software.0414263d.async.js` |
| `APPLICATION_EXCUTE_IS_EMPTY` | 应用启动程序为空 | `p__operate__home__index.6a1b84d4.async.js` |
| `DATA_BACKUP_TIP2` | 所有的业务数据库都没有上传初始化SQL文件，中止备份 | `p__DataBackup.943b663b.async.js` |
| `DELETE_CONFIGMAP_FILE_FAILED` | 所选配置文件已关联服务，不允许删除！ | `p__ServiceConfig.75c4138f.async.js` |
| `DELETE_CONFIGMAP_FAILED` | 所选配置组已关联服务，不允许删除！ | `p__ServiceConfig.75c4138f.async.js` |
| `OPEN_CLIENT_FAILED` | 打开客户端失败 | `p__operate__home__index.6a1b84d4.async.js` |
| `EXCUTE_FAILED` | 执行失败 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `EXCUTE_TIMEOUT` | 执行超时 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `BUSINESS_DATA_BACKUP_FAIL` | 数据备份失败 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `LOG_DOWNLOAD_FILE_ERROR` | 文件下载出错，请重试或检查链接是否有效 | `umi.js` |
| `CHOOSE_IMG_MAX` | 文件大小不能超过{ max }KB | `p__user__user-setting.2fb4ce6c.async.js` |
| `CONNECT_FAILE` | 无法连接 | `p__DataSync__components__SyncData.d4bc3859.async.js` |
| `UPDATE_FAILED` | 更新失败 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `UPDATE_TIMEOUT` | 更新超时 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `SERVICE_STOP` | 服务未启动 | `p__ServicePod.40abd590.async.js` |
| `SERVICE_STOP_OR_STARTING` | 服务未启动或正在启动 | `p__ServicePod.40abd590.async.js` |
| `CLEAN_ENVIRONMENT_FAILED_TIP` | 清理系统环境失败，请尝试将节点重启后再执行该操作！ | `p__SystemOverview.11c04440.async.js` |
| `UNIFY_CLUSTER_ETCD_FAIL` | 统一集群Etcd失败 | `layouts__index.b7ecae5b.async.js` |
| `ADD_ONE_NOEDPORT_AT_LEAST` | 至少添加一个NodePort | `5328.da219808.async.js` |
| `COMMAND_ONE_AT_LEAST` | 至少添加一个命令 | `5328.da219808.async.js` |
| `GET_SERVICE_INFO_FAILED` | 获取服务信息失败 | `5328.da219808.async.js` |
| `FORM_VALIDATION_FAILED` | 表单验证失败，请检查输入内容 | `5328.da219808.async.js` |
| `AUTH_CHOOSESERVICE` | 请先选择服务 | `p__ServiceAuth.8f605885.async.js` |
| `RESTORE_MULTI_ZIP_FAILED` | 请勿上传多个框架数据包和业务数据包，请检查是否有重复ZIP包存在于上传列表中 | `p__DataBackup.943b663b.async.js` |
| `FILE_NOT_EMPTY` | 请勿上传空内容文件 | `layouts__index.b7ecae5b.async.js` |
| `APPLICATION_INFO_ERROR` | 请检查应用信息是否填写完整！ | `p__software.0414263d.async.js` |
| `LOG_REQUEST_ERROR` | 请求失败 | `umi.js` |
| `LOG_ANALYSIS_ERROR` | 返回数据解析失败 | `umi.js` |
| `CONNECTION_FAILED` | 连接失败 | `p__SystemOverview.11c04440.async.js` |
| `CONNECT_TERMINAL_ERROR_TRY_RECONNECT` | 连接终端异常,请尝试重新连接 | `p__ServicePod.40abd590.async.js` |
| `ERROR_TEXT` | 错误 | `p__DataBackup.943b663b.async.js` |
| `MIRROR_TEXT` | 镜像 | `p__DataBackup.943b663b.async.js` |
| `MIRROR_UPLOAD_FAILED_LIST` | 镜像上传失败列表 | `p__mirror__list.3e731c5d.async.js` |

### 信息（14）

| Key | 厂商文案 | 出现位置 |
|---|---|---|
| `CLOSE_CAPSLOCK` | 大写锁定关闭 | `p__user__login__index.b79c8792.async.js` |
| `OPEN_CAPSLOCK` | 大写锁定开启 | `p__user__login__index.b79c8792.async.js` |
| `APPLICATION_ENTRY_SERVICE_STARTING` | 应用入口服务启动中 | `p__software.0414263d.async.js` |
| `APPLICATION_ENTRY_SERVICE_STOPPED` | 应用入口服务已停止 | `p__software.0414263d.async.js` |
| `NONE_JOB_BE_EXCUTED` | 当前任务没有被执行 | `p__ContinuousIntegration.128c1b7b.async.js` |
| `ACCESS_CS_APPLICATION_ERROR` | 当前应用为CS应用，请使用框架客户端访问 | `p__software.0414263d.async.js` |
| `APPLICATION_DOWNLOAD_ERROR` | 当前应用暂未关联任何服务，无法下载 | `p__software.0414263d.async.js` |
| `CURRENT_APPLICATION_NONE_ENTRY` | 当前应用未配置访问入口 | `p__software.0414263d.async.js` |
| `CURRENT_MODE_IS_TARGET` | 当前模式已是目标模式，无需替换 | `layouts__index.b7ecae5b.async.js` |
| `CURRENT_LANG_IS_TARGET` | 当前语言版本已是目标版本，无需替换 | `3594.643edb1d.async.js` |
| `NOTIFICATION_HOST_MONITOR_MESSAGE` | 正在重启{ hostIP }的文件系统，请稍等... | `p__SystemOverview.11c04440.async.js` |
| `BS_APPLICATION_ENTRY_IS_EMPTY` | 该BS应用未设置入口 | `p__software.0414263d.async.js` |
| `DEFAULT_LANG_NOTCAN_DELETE` | 语言的默认版本不能删除 | `3594.643edb1d.async.js` |
| `NONE_VALUE_ERROR` | 请先输入内容 | `p__NetService__components__NetServiceViewer.af3b0d37.async.js` |

### 警告（6）

| Key | 厂商文案 | 出现位置 |
|---|---|---|
| `ONE_ALERT_RULE_AT_LEAST` | 告警规则至少保留一个 | `p__ResourceAlert.75b15056.async.js` |
| `NO_NEED_TO_BALANCE_NODE_RESOURCES` | 当前系统状态下无需均衡节点资源 | `p__SystemOverview.11c04440.async.js` |
| `MAPPING_PORT_AT_LEAST` | 映射端口至少保留一个 | `p__ServiceManage.1f5aedf9.async.js` |
| `PLEASE_CHECK_THE_DATA_YOU_WANT_TO_BACK_UP_FIRST` | 请先勾选要备份的数据 | `p__MySQLSetting__components__DatabaseInfo.4b28a3e0.async.js` |
| `SELECT_DATA` | 请选择数据 | `p__DataBackup.943b663b.async.js` |
| `THRESHOLD_ONE_AT_LEAST` | 阈值至少保留一个 | `p__AutoScale.63beabe8.async.js` |

### 警告（warning，6）

| Key | 厂商文案 | 出现位置 |
|---|---|---|
| `POD_HAS_NO_SERVICE_NAME` | Pod没有服务名称 | `p__ServicePod.40abd590.async.js` |
| `DISABLE_ADMIN_ERROR` | admin用户为默认管理员，不可禁用 | `p__user__user-setting.2fb4ce6c.async.js` |
| `FILE_INFO_ERROR` | 文件信息有误 | `p__ServiceManage.1f5aedf9.async.js` |
| `NOT_WRITTEN_DELETE_TIME` | 未填写删除时间 | `p__StatusMonitorResources.595ac025.async.js` |
| `PLEASE_FILL_IN_MEMORY_ALARM` | 未填写存储内存告警值 | `p__StatusMonitorResources.595ac025.async.js` |
| `PLEASE_FILL_IN_CONTAINER_REMIDER` | 未填写存储时长 | `p__StatusMonitorResources.595ac025.async.js` |

## 三、确认弹窗文案（19 组）

| 场景 | Key | 厂商文案 |
|---|---|---|
| 删除语言版本 | `DELETE_LANG_TITLE` | 删除语言版本 |
|  | `DELETE_LANG_CONTENT` | 确认是否删除该语言版本？ |
|  | `DELETE_SUCCESS` | 删除成功 |
|  | `DEFAULT_LANG_NOTCAN_DELETE` | 语言的默认版本不能删除 |
| 重置平台重置密码 | `CONFIRM_RESET_PASSWORD_TITLE` | 请输入旧的重置密码 |
|  | `CONFIRM_RESET_PASSWORD_ITEM` | 密码 |
|  | `CONFIRM_RESET_PASSWORD_ITEM_ERROR_MESSAGE1` | 密码不能为空 |
|  | `CONFIRM_RESET_PAASWORD_ITEM_PLACEHOLDER` | 请输入密码 |
| 清除平台授权 | `CONFIRM_PLATFORM_AUTH_TITLE` | 清除授权 |
|  | `CONFIRM_PLATFORM_AUTH_CONTENT` | 确认清除授权？ |
|  | `CONFIRM_RESET_SUCCESS_TEXT` | 清除成功！ |
|  | `UPLOAD_PLATFORM_AUTH_TEXT` | 上传授权码文件 |
|  | `SAVE_TEXT` | 保存 |
| 注销登录 | `CONFIRM_LOGIN_TITLE` | 注销登录 |
|  | `CONFIRM_LOGIN_CONTENT` | 确认注销登录？ |
|  | `LOGOUTING` | 退出中... |
| Prometheus 健康修复 | `CONFIRM_TEXT` | 提示 |
|  | `HEALTH_TIP` | 健康检查发现 Prometheus 数据存在异常，可能影响监控和告警准确性。建议执行数据修复。修复过程中 Prometheus 可能会短暂不可用。 |
|  | `HEALTH_REPAIR` | 修复 |
|  | `CLOSE` | 关闭 |
| 数据备份提示 | `CONFIRM_TEXT` | 提示 |
|  | `DATA_BACKUP_TIP1` | 某些业务数据库没有上传初始化SQL文件，将不会备份这些数据库，是否继续？ |
|  | `DATA_BACKUP_TIP2` | 所有的业务数据库都没有上传初始化SQL文件，中止备份 |
| 取消本次备份 | `CONFIRM_TEXT` | 提示 |
|  | `CANCEL_DATA_BACKUP_TIP` | 本次备份的数据将不保存，且不影响上一次备份的数据，确认是否取消本次备份？ |
|  | `CANCELING_BACKUP` | 正在取消一键备份 |
|  | `CANCEL_BACKUP_SUCCESS` | 已成功取消一键备份！ |
| 导出数据提示 | `CONFIRM_TEXT` | 提示 |
|  | `EXPORT_DATA_TIP1` | 在导出之前，请确保已进行备份操作，否则将会导出上次的备份数据！ |
|  | `EXPORT_DATA_TIP2` | 注意：若在导出过程中出现某项的下载进度卡住了，请关闭弹窗，把已经下载好的文件从下载列表中删除，重新导出。 |
|  | `RESET_IN_ONCE` | 一键重置 |
|  | `RESET_DATA_TIP` | 确认重置所有数据？重置之后框架数据将恢复到初始状态。 |
|  | `PASSWORD` | 密码 |
| 一键重置 | `RESET_IN_ONCE` | 一键重置 |
|  | `RESET_DATA_TIP` | 确认重置所有数据？重置之后框架数据将恢复到初始状态。 |
|  | `PASSWORD` | 密码 |
|  | `VALIDATE_PASSWORD_NOT_EMPTY` | 密码不能为空 |
|  | `INPUT_PASSWORD_TIP` | 请输入密码 |
| 覆盖同步 | `OVERLOAD_SYNC` | 覆盖同步 |
|  | `OVERLOAD_SYNC_TIP` | 确认是否继续进行操作？若继续操作，服务器数据将会被源服务器数据覆盖 |
| 解除关联应用 | `CANCEL_RELATE_APPLICATION` | 解除关联应用 |
|  | `CANCEL_RELATE_APPLICATION_TIP` | 确认解除关联该应用?解除关联之后该应用将与席位解绑，席位下的用户将看不到该应用。 |
|  | `DISASSOCIATE_SUCCESS` | 解除关联成功！ |
| 解除关联用户 | `CANCEL_RELATE_USER` | 解除关联用户 |
|  | `CANCEL_RELATE_USER_TIP` | 确认解除关联该用户?解除关联之后该用户将与席位解绑，用户将无法登陆该此席位。 |
|  | `USER_NAME` | 用户名 |
|  | `UPDATE_DATE` | 更新时间 |
|  | `DISASSOCIATE_SUCCESS` | 解除关联成功！ |
| 删除服务 | `DELETE_SERVICE` | 删除服务 |
|  | `DELETE_SERVICE_CONTENT` | 确认删除所选服务: { name } ? |
|  | `BACTH_DELETE_SERVICE_CONTENT` | 确认删除所选服务? |
|  | `DELETE_IN_PROCESSING` | 正在删除 |
|  | `DELETE_SUCCESS` | 删除成功 |
| 删除子角色 | `DELETE_SUB_ROLE` | 删除角色 |
|  | `DELETE_SUB_ROLE_TIP` | 确认该子角色删除? |
|  | `DELETE_SUB_ROLE_CONTENT` | 确认删除所选子角色？所选角色为：{ list } |
|  | `MESSAGE_DELETE_SUCCESS_TEXT` | 删除成功！ |
| 删除用户 | `DELETE_USER` | 删除用户 |
|  | `DELETE_USER_TIP` | 确认该用户删除? |
|  | `USER_DELETE_SUCCESS` | 用户删除成功 |
| 重置数据 | `CONFIRM_RESET` | 确认重置{ dataKeyString }？重置之后{ dataKeyString }将恢复到初始状态。 |
| 删除进行中 | `DELETE_IN_PROCESSING` | 正在删除 |
| 删除成功提示 | `DELETE_SUCCESS` | 删除成功 |
|  | `MESSAGE_DELETE_SUCCESS_TEXT` | 删除成功！ |

## 四、表单校验与操作提示（239 条）

| Key | 厂商文案 |
|---|---|
| `ACCESS_CS_APPLICATION_ERROR` | 当前应用为CS应用，请使用框架客户端访问 |
| `ACCOUNT_LENGTH_RULE` | 账号长度须在2-36字符之间 |
| `ACCOUNT_NOT_EMPTY_TIP` | 账号不能为空 |
| `ADD_ALERT_RULE` | 添加告警规则 |
| `ADD_NODE_NAME_CHECK_TIP` | 节点名称{ nodeName }已经被使用，请重新填写! |
| `ADD_ONE_NOEDPORT_AT_LEAST` | 至少添加一个NodePort |
| `ALERT_RULES` | 告警规则 |
| `APPLICATION_DOWNLOAD_ERROR` | 当前应用暂未关联任何服务，无法下载 |
| `APPLICATION_EXCUTE_IS_EMPTY` | 应用启动程序为空 |
| `APPLICATION_INFO_ERROR` | 请检查应用信息是否填写完整！ |
| `APPLICATION_KEY_LENGTH_RULE` | 应用标识不能超过36字符 |
| `APPLICATION_KEY_RULE1` | 应用标识不能以数字开头 |
| `APPLICATION_KEY_RULE2` | 应用标识只能包含小写字母、数字和中划线 |
| `APPLICATION_NAME_LENGTH_RULE` | 应用名称须在2-100字符之间 |
| `AUTH_CODE_ERROR_MESSAGE` | 请输入授权码! |
| `AUTH_SERVICE_TIP` | 您是否确认修改服务授权？修改授权后，会自动重启已授权服务。 |
| `BACTH_DELETE_CLIENT_TIP` | 确认删除所选程序包？ |
| `BATCH_DELTE_CLIENT_PACKAGE_TIP` | 确认删除所选安装包？ |
| `BELONG_TO_SERVICE_NOT_EMPTY` | 所属服务不能为空 |
| `BS_APPLICATION_ENTRY_IS_EMPTY` | 该BS应用未设置入口 |
| `BUSINESS_DATA_BACKUP_TIP` | 备份数据库数据，防止节点宕机后数据丢失 |
| `CANCEL_AUTH_TIP` | 您是否确认取消服务授权？取消授权后，会自动重启服务。 |
| `CANCEL_CONFIRM_TIP` | 确认取消吗? |
| `CANCEL_DATA_BACKUP_TIP` | 本次备份的数据将不保存，且不影响上一次备份的数据，确认是否取消本次备份？ |
| `CANCEL_RELATE_APPLICATION_TIP` | 确认解除关联该应用?解除关联之后该应用将与席位解绑，席位下的用户将看不到该应用。 |
| `CANCEL_RELATE_USER_TIP` | 确认解除关联该用户?解除关联之后该用户将与席位解绑，用户将无法登陆该此席位。 |
| `CLEAN_ENVIRONMENT_FAILED_TIP` | 清理系统环境失败，请尝试将节点重启后再执行该操作！ |
| `CLEAN_SYSTEM_ENVIRONMENT_TIP` | 该项应该在所填节点IP删除失败或添加失败后选择“是”！ |
| `CLOSE_EXPORT_MODAL_TIP` | 确认关闭弹窗？关闭后，数据导出将会被取消！ |
| `CLOSE_UPLOAD_MODAL_TIP1` | 确认关闭弹窗？关闭后，数据上传将会被取消！ |
| `CLOSE_UPLOAD_MODAL_TIP2` | 注意：若中途取消上传，已经上传完成的数据还原不会被取消！将会继续进行！ |
| `COMMAND_ONE_AT_LEAST` | 至少添加一个命令 |
| `CONFIGMAP_FILE_INPUT_TIP` | 请上传文件或直接输入内容 |
| `CONFIGMAP_FILE_NAME_NOT_EMPTY` | 配置文件名称不能为空 |
| `CONFIGMAP_FILE_NAME__RULE` | 配置文件名称只能包含大小写字母、数字和中划线 |
| `CONFIGMAP_FILE_NAME__RULE1` | 配置文件名称不能包含 / 或空格 |
| `CONFIGMAP_FILE_NAME__RULE2` | 配置文件名称不能以 - 或 '.' 开头 |
| `CONFIGMAP_FILE_NAME__RULE3` | 配置文件名称只能包含字母、数字、- 、. 和 _ 组合 |
| `CONFIGMAP_FILE_NAME__RULE4` | 配置文件名称 '.' 不能在结尾 |
| `CONFIGMAP_FILE_NAME__RULE5` | 配置文件名称只能有一个 '.' |
| `CONFIGMAP_FILE_NAME__RULE6` | 配置文件名称必须包含后缀 |
| `CONFIGMAP_FILE_NAME__RULE7` | 配置文件名称的后缀名必须是2-6个小写字母 |
| `CONFIGMAP_NAME_LENGTH_RULE` | 配置组名称不能超过36字符 |
| `CONFIGMAP_NAME_NOT_EMPTY_RULE` | 配置组名称不能为空 |
| `CONFIGMAP_NAME_RULE1` | 配置组名称不能以数字开头 |
| `CONFIGMAP_NAME_RULE2` | 配置组名称只能包含小写字母、数字和中划线 |
| `CONFIG_LOAD_IMAGE_ENV_TIP` | 镜像的环境变量命名可能不规范, 请修改后保存! |
| `CONFIRM_RESET_PASSWORD_ITEM_ERROR_MESSAGE1` | 密码不能为空 |
| `CONNECT_TERMINAL_ERROR_TRY_RECONNECT` | 连接终端异常,请尝试重新连接 |
| `CONTENT_NOT_EMPTY` | 内容不能为空 |
| `CPU_USED_CLOSE_TO_LIMIT` | CPU占用接近限制 { limit }% |
| `DATABASE_NAME_RULE1` | 数据库名不能为空且长度不能超过36字符 |
| `DATABASE_NAME_RULE2` | 数据库名只能包含小写字母、下划线和数字 |
| `DATABASE_USER_DESCRIPTION_LENGTH_RULE` | 数据库用户描述不能超过255字符 |
| `DATABASE_USER_NAME_LENGTH_RULE` | 用户名长度须在2-32字符之间 |
| `DATA_BACKUP_TIP1` | 某些业务数据库没有上传初始化SQL文件，将不会备份这些数据库，是否继续？ |
| `DATA_BACKUP_TIP2` | 所有的业务数据库都没有上传初始化SQL文件，中止备份 |
| `DELETE_AUTO_SCALING_STRATEGY_TIP` | 确认删除该自动伸缩策略？此操作不可逆。 |
| `DELETE_CLIENT_PACKAGE_TIP` | 确认删除该安装包 |
| `DELETE_CLIENT_TIP` | 确认删除该程序包 |
| `DELETE_CONFIGMAP_TIP` | 确认是否删除配置组{ name } |
| `DELETE_CONFIGMAP_TIP1` | 注意：批量删除不会检查配置组是否已经关联服务，会强制删除配置组！ |
| `DELETE_DEPLOY_FILE_TIP` | 确认删除该部署文件？此操作不可逆。 |
| `DELETE_FILE_TIP` | 确认删除该文件? |
| `DELETE_LOG_ALERT_RECORD_TIP` | 确认删除该日志告警记录？此操作不可逆。 |
| `DELETE_LOG_ALERT_STRATEGY_TIP` | 确认删除该日志告警策略？此操作不可逆。 |
| `DELETE_POD_TIP` | 确认删除？此操作不可逆。 |
| `DELETE_RESOURCE_ALERT_RECORD_TIP` | 确认删除该资源告警记录？此操作不可逆。 |
| `DELETE_RESOURCE_ALERT_STRATEGE_TIP` | 确认删除该资源告警策略？此操作不可逆。 |
| `DELETE_ROLE_TIP` | 确认删除该席位?删除之后席位将与用户和应用等解绑，可能导致用户无法登录系统。 |
| `DELETE_SERVICE_SEARCHING_TIP` | 确认删除该服务发现？此操作不可逆。 |
| `DELETE_SERVICE_TIP` | 确认删除服务？若此服务已关联应用，删除服务后可能无法正常运行。此操作不可逆。 |
| `DELETE_SUB_ROLE_TIP` | 确认该子角色删除? |
| `DELETE_TIP` | 确认删除吗? |
| `DELETE_USER_TIP` | 确认该用户删除? |
| `DELTE_APPLICATION_TIP` | 确认删除该应用?删除之后应用关联的席位将看不到此应用。 |
| `DELTE_VIRTUAL_IP_TIP` | 确认删除该虚拟IP？此操作不可逆。 |
| `DESCRIPTION_RULE` | 描述不能超过{ max }字符 |
| `DISABLE_ADMIN_ERROR` | admin用户为默认管理员，不可禁用 |
| `DOCKERFILE_NOT_EMPTY` | Dockerfile内容不能为空 |
| `DOMAIN_LENGTH_RULE` | 域名不能超过36字符 |
| `EMAIL_RULE` | 请输入正确的邮箱！ |
| `ENV_VALUE_NOT_EMPTY` | 环境变量的值不能为空 |
| `ENV_VALUE_RULE1` | 变量名只能以字母、下划线、中划线作为开头 |
| `ENV_VALUE_RULE2` | 变量名只能由字母、数组、下划线、中划线、小数点组成 |
| `ENV_VALUE_RULE3` | 变量名长度在2~63个字符之间 |
| `ERROR_DEBUG_WINDOW` | 错误调试窗口 |
| `ERROR_INFO` | 错误信息 |
| `ERROR_TEXT` | 错误 |
| `EXCUTE_APPLICATION_NAME_LENGTH_RULE` | 主程序名须在2-26字符之间 |
| `EXPORT_DATA_TIP` | 在导出进行的过程中，请不要关闭弹窗，否则数据导出将会被取消！ |
| `EXPORT_DATA_TIP1` | 在导出之前，请确保已进行备份操作，否则将会导出上次的备份数据！ |
| `EXPORT_DATA_TIP2` | 注意：若在导出过程中出现某项的下载进度卡住了，请关闭弹窗，把已经下载好的文件从下载列表中删除，重新导出。 |
| `EXPORT_NOT_SUPPORT_WEB_BROWSER` | 当前浏览器不支持一键导出，请使用Chromium内核的浏览器进行一键导出！ |
| `FILE_INFO_ERROR` | 文件信息有误 |
| `FILE_NOT_EMPTY` | 请勿上传空内容文件 |
| `FILE_PATH_NOT_EMPTY` | 文件路径不能为空 |
| `FLAG_NOT_EMPTY` | 标识不能为空 |
| `HEALTH_PORT_RULE` | 端口数值大小在1~65535之间 |
| `HEALTH_TIP` | 健康检查发现 Prometheus 数据存在异常，可能影响监控和告警准确性。建议执行数据修复。修复过程中 Prometheus 可能会短暂不可用。 |
| `HOSTNAME_RULE` | 由小写字母、数字或-” 组成，并且必须以字母或数字开始和结束 |
| `HOST_STATUS_PIE_TOOLTIP` | 个节点 |
| `HOST_TAG_NOT_EMPTY` | 主机标签值不能为空 |
| `HOST_TERMINAL_ERROR_MESSAGE` | 连接出现异常（点击重连） |
| `HTTP_HEALTH_CHECK_TIP` | 通过 HTTP GET 请求进行健康检查。如果响应状态码小于 400，则认为容器健康 |
| `ID_ADDRESS_NOT_EMPTY_TIP` | IP地址不能为空 |
| `ILLEGAL_PATH_RULE` | 非法路径 |
| `IMAGE_KEY_RULE1` | 镜像名称不能以数字开头 |
| `IMAGE_KEY_RULE2` | 镜像名称只能包含小写字母、数字和中划线 |
| `IMPORT_COVER_TIP` | 导入的重复数据是否覆盖 |
| `IMPORT_DATABASE_TIP` | 注意：不会覆盖当前已有的数据！ |
| `INIT_SQL_FILE_RULE` | 初始化SQL文件不能为空 |
| `INIT_SQL_FILE_TIP` | 导入的外部SQL文件禁止包含删除数据库、清空数据库脚本 |
| `INPUT_ACCESS_PATH_TIP` | 请输入访问路径! |
| `INPUT_APPLICATION_NAME_TIP` | 请输入应用名称! |
| `INPUT_EXCUTE_APPLICATION_NAME_TIP` | 请输入应用主程序名! |
| `INPUT_EXCUTE_NAME_TIP` | 请输入主程序名! |
| `INPUT_EXCUTE_REMOTE_HOST_USER_NAME_TIP` | 请输入远程主机用户名! |
| `INPUT_PASSWORD_TIP` | 请输入密码 |
| `INPUT_REMOTE_HOST_TIP` | 请输入远程主机IP! |
| `INPUT_REMOTE_HOST_USER_NAME_TIP` | 请输入主机用户名! |
| `INPUT_REMOTE_HOST_USER_PASSWORD_TIP` | 请输入主机用户密码! |
| `INPUT_USER_NAME_RULE` | 请输入用户名 |
| `INPUT_USER_PASSWORD_RULE` | 请输入密码 |
| `INSTANCE_TOTAL_NOT_EMPTY` | 实例数量不能为空 |
| `IP_RULE_ERROR_MESSAGE` | 请输入正确的IP地址！ |
| `IP_RULE_ERROR_MESSAGE2` | IP地址已存在！ |
| `LANG_NOT_MODULES_TIP` | 请先选择语言 |
| `LANG_NOT_VERSION_TIP` | 请先选择模块 |
| `LAYOUT_AUTH_TIP` | 框架试用还有{ trialDay }天后到期,请进行 |
| `LENGTH_RULE` | 长度须在2-36字符之间 |
| `MACHINE_CODE_ERROR_MESSAGE` | 未能成功获取机器码 |
| `MAPPING_PORT_AT_LEAST` | 映射端口至少保留一个 |
| `MAXIMUM_INSTANCE_NOT_EMPTY` | 最大实例数不能为空 |
| `MEMORT_LIMIT` | 内存限制 |
| `MEMORY_RULE` | 内存值在{ min }~{ max }之间 |
| `MEMORY_USED_CLOSE_TO_LIMIT` | 内存占用接近限制 { limit }% |
| `MINIMAL_INSTANCE_NOT_EMPTY` | 最小实例数不能为空 |
| `MIRROR_NAME_LENGTH_RULE` | 镜像名称不能超过36字符 |
| `MODAL_ADD_GROUP_ITEM_NAME_RULE_MESSAGE1` | 仓库组名称长度须在2~255个字符之间 |
| `MODAL_ADD_GROUP_ITEM_NAME_RULE_MESSAGE2` | 仓库组名称不能为空 |
| `MODAL_ADD_GROUP_ITEM_NAME_RULE_MESSAGE3` | 仓库组名称只能包含小写字母、数字、中划线和下划线 |
| `MODAL_ADD_GROUP_ITEM_NAME_RULE_MESSAGE4` | 仓库组名称不能以中划线和下划线开始 |
| `MODAL_PALTFORM_AUTH_ITEM_MAP_STATUS_ERROR_MESSAGE` | 未获取到地图授权 |
| `MODAL_TAB_AUTH_SETTING_ITEM_PASSWROD_LIMIT` | 密码重试次数 |
| `MODAL_TAB_AUTH_SETTING_ITEM_PASSWROD_LIMIT_OPTION1` | 3次 |
| `MODAL_TAB_AUTH_SETTING_ITEM_PASSWROD_LIMIT_OPTION2` | 5次 |
| `MODAL_TAB_AUTH_SETTING_ITEM_PASSWROD_LIMIT_OPTION3` | 7次 |
| `MODAL_TAB_SITE_INFO_ITEM_STATION_FLAG_ERROR_MESSAGE1` | 请输入站点标识 |
| `MODAL_TAB_SITE_INFO_ITEM_STATION_FLAG_ERROR_MESSAGE2` | 站点标识须在2-36字符之间 |
| `MODAL_TAB_SITE_INFO_ITEM_STATION_NAME_ERROR_MESSAGE1` | 请输入站点名称! |
| `MODAL_TAB_SITE_INFO_ITEM_STATION_NAME_ERROR_MESSAGE2` | 站点名称须在2-36字符之间 |
| `MONITOR_CYCLE_NOT_EMPTY` | 监控周期不能为空 |
| `MUST` | 必须 |
| `MUST_NOT` | 必须不 |
| `NAME_NOT_EMPTY` | 名称不能为空 |
| `NETWORK_ERROR` | 网络异常，请检查网络连接后重试 |
| `NONE_PERMISSION_DELETE_LIST_ERROR` | 其中无权限删除：({ list }) |
| `NONE_SEARCH_ERROR` | 暂未发现错误 |
| `NONE_VALUE_ERROR` | 请先输入内容 |
| `NOT_SET_MAP_IP_TIP` | 未设置当前地理信息系统的IP地址，请前往「设置」中设置IP地址 |
| `NOT_SUPPORT_FILE_TYPE` | 不支持的文件类型 |
| `ONE_ALERT_RULE_AT_LEAST` | 告警规则至少保留一个 |
| `OVERLOAD_SYNC_TIP` | 确认是否继续进行操作？若继续操作，服务器数据将会被源服务器数据覆盖 |
| `PASSWORD_RULE_ERROR_MESSAGE` | 密码长度须在6-36字符之间 |
| `PATH_NOT_EMPTY` | 路径不能为空 |
| `PATH_RULE` | 以 / 开头，由数字、字母和中划线组成 |
| `PATH_RULE1` | 以/开头，由数字、字母、中划线、下划线组成！ |
| `PENDDING_ALERT_RULE` | 服务启动时间 { operator } { value }秒 |
| `PERCENT_REQUIRED` | 请输入百分比 |
| `PLEASE_CHECK_THE_DATA_YOU_WANT_TO_BACK_UP_FIRST` | 请先勾选要备份的数据 |
| `PLEASE_FILL_IN_CONTAINER_REMIDER` | 未填写存储时长 |
| `PLEASE_FILL_IN_MEMORY_ALARM` | 未填写存储内存告警值 |
| `PLEASE_INPUT_CLIENT_PACKAGE_SEARCH` | 输入程序包名搜索 |
| `PLEASE_INPUT_SERVICE_NAME_SEARCH` | 请输入服务名/服务标识搜索 |
| `PLEASE_SELECT` | 请选择 |
| `PLEASE_SELECT_APPLICATION` | 请选择应用 |
| `PLEASE_SELECT_CONFIGMAP` | 请选择配置组 |
| `PLEASE_SELECT_SUB_ROLE` | 请选择子角色 |
| `PLEASE_SELECT_USER` | 请选择用户 |
| `PORT_NOT_EMPTY` | 端口不能为空 |
| `PORT_RULE` | 端口数值大小在10000~65535之间 |
| `RESET_DATA_BUTTON_TIP` | 重置框架数据（非备份数据） |
| `RESET_DATA_TIP` | 确认重置所有数据？重置之后框架数据将恢复到初始状态。 |
| `RESTART_ALERT_RULE` | 任一容器连续重启 { operator }分钟内重启 > { value }次 |
| `RESTART_POD_TIP` | 确认重新分配？此操作不可逆。 |
| `RESTART_SERVICE_TIP` | 您是否确定重启服务？ |
| `RESTORE_IMAGE_ERROR` | { name }解析失败，您可以在镜像管理-镜像仓库-上传记录中查看进度 |
| `ROLE_KEY_LENGTH_RULE` | 唯一标识不能超过36字符 |
| `ROLE_NAME_LENGTH_RULE` | 席位名称不能超过100字符 |
| `ROLE_NAME_NOT_EMPTY` | 席位名称不能为空 |
| `ROLE_NOT_EMPTY` | 席位不能为空 |
| `ROLE_NOT_SUPPORT_JSXX` | 当前席位不支持即时消息系统 |
| `ROLE_NOT_SUPPORT_JYWD` | 当前席位不支持文电系统 |
| `RUNNING_MIN_SET_TIP` | 仅启动最小集中的应用，停止其他应用运行 |
| `SEARCH_RULE` | 关键字搜索长度不能超过{ max }字符 |
| `SELECT_APPLICATION_TYPE_TIP` | 请选择应用类型! |
| `SELECT_ONE_CONFIGMAP_AT_LEAST` | 请选择至少一个配置文件 |
| `SERVER_NAME_RULE` | 只能包含小写字母、数字、中划线，且以小写字母开头，小写字母或数字结尾，字符长度在3~45之间 |
| `SERVICE_KEY_INPUT_RULE1` | 服务标识只能包含小写字母、数字、中划线，且以小写字母开头，小写字母或数字结尾，字符长度在3~45之间 |
| `SERVICE_KEY_INPUT_RULE2` | 请输入服务标识 |
| `SERVICE_NAME_LENGTH_RULE` | 服务名称不能超过100字符 |
| `SERVICE_NAME_NOT_EMPTY` | 服务名称不能为空 |
| `SERVICE_NAME_RULE` | 服务名称不能以数字开头 |
| `SERVICE_SEARCH_RULE` | 关键字搜索长度不能超过{ max }字符 |
| `SON_ROLE_KEY_LENGTH_RULE` | 子角色名不能超过100字符 |
| `SPECIAL_CHAR_RULE` | 不允许包含特殊字符 |
| `START_SERVICE_TIP` | 您是否确定启动服务？ |
| `STOP_SERVICE_TIP` | 确认停止服务？若此服务已关联应用，停止服务后可能无法正常运行。 |
| `STRTEGT_NAME_LENGTH_RULE` | 策略名称不能超过36字符 |
| `STRTEGY_NAME_NOT_EMPTY_RULE` | 策略名称不能为空 |
| `STRTEGY_NAME_RULE1` | 策略名称不能以数字开头 |
| `STRTEGY_NAME_RULE2` | 策略名称只能包含小写字母、数字和中划线 |
| `STRTEGY_NAME_RULE3` | 策略名称已存在 |
| `STRTEGY_VALUE_RULE` | 阈值只能输入整数 |
| `SUB_ROLE_NAME_NOT_EMPTY` | 子角色名不能为空 |
| `SYNC_TIP` | 提示：源服务器的数据将同步到本服务器 |
| `SYNC_TOOLTIP` | 若单选某个数据项，其关联的内容不会同步，例如只同步用户数据，其关联的席位数据不会被同步，只有同时勾选席位数据和用户数据，关联关系才会完整；同步数据库需要源服务器已备份过数据库，需要输入源服务器IP并获取到数据库信息后才能勾选 |
| `TAG_NOT_EMPTY` | 标签值不能为空 |
| `TCP_HEALTH_CHECK_TIP` | 检测端口是否为打开状态，若端口为关闭或进程停止关闭状态，则健康检查不通过 |
| `THRESHOLD_NOT_EMPTY` | 阈值不能为空 |
| `THRESHOLD_ONE_AT_LEAST` | 阈值至少保留一个 |
| `UNIFY_CLUSTER_ETCD_CONFIG_TIP` | 集群Etcd节点恢复后，恢复后的节点使用的Etcd与当前不一致，请手动选择来统一集群状态。 |
| `UNIQUE_ALERT_TYPE_RULE` | 告警类型不能重复 |
| `UNIQUE_FLAG_NOT_EMPTY` | 唯一标识不能为空 |
| `UNIQUE_PORT_RULE` | 已填写过该端口 |
| `UPLOAD_FILE_TIP` | 单击或拖动文件到该区域以上传 |
| `UPLOAD_PICTURE_ERROR` | 上传失败，请重新上传 |
| `UPLOAD_SQL_FILE_TIP` | 单击或拖动SQL文件到该区域以上传 |
| `UPLOAD_ZIP_FILE_TIP` | 单击或拖动tar.gz .zip文件到该区域上传 |
| `USER_NAME_LENGTH_RULE` | 用户名长度须在2-36字符之间 |
| `USER_NAME_NOT_EMPTY` | 用户名不能为空 |
| `VALIDATE_PASSWORD_NOT_EMPTY` | 密码不能为空 |
| `VALUE_NOT_EMPTY_RULE` | 数值不能为空 |
| `VERSION_NUMBER_NOT_EMPTY` | 版本号不能为空 |
| `VERSION_NUMBER_TIP` | 格式必须为版本号-日期，例如1.02.31-20230220 |
| `VERSION_RULE` | 请输入正确的版本号格式，例1.0.9 |
| `WARNING_LENGTH` | 存储时长 |
| `WHITE_SPACE_RULE_ERROR_MESSAGE` | 不能包含空白字符 |

## 五、本项目的对齐结果

### 5.1 通知组件

`src/components/ui.tsx` 的 `ToastHost` 已按厂商 notification 重写：

| 项 | 改前 | 改后（对齐厂商） |
|---|---|---|
| 位置 | 顶部居中 | 右上角，距上/右 24px |
| 宽度 | 420px 自适应 | 384px |
| 背景/圆角 | 深色卡片 + 4px 圆角 | `paper-2` + 0 圆角（浅色为白） |
| 主文案 | 14px 加粗 | 16px / 24px 行高 |
| 辅助文案 | 14px | 14px / 22px |
| 图标 | 15px | 22px |
| 关闭 | 行内按钮 | 右上角绝对定位 `×` |
| 时长 | 4.2s | 4.5s |
| 动画 | 顶部下滑 | 右侧滑入 |

错误提示的行为也与厂商一致：**有后端 `msg` 时，主文案直接展示 `msg`**，不再用「删除失败」占据主标题；
成功/提示仍保留 16px 主文案 + 可选辅助说明。

### 5.2 文案归一化

新增 `src/lib/vendor-messages.ts`，在 toast store 出口统一把旧文案归一成厂商口吻，
覆盖 346 处 toast 调用、124 个非错误标题中的 114 个；未命中的是「未找到节点」「请先选择服务」这类信息/警告，保持原样。

| 旧文案（调用方） | 展示文案（对齐后） | 厂商依据 |
|---|---|---|
| 删除成功 | 删除成功！ | `MESSAGE_DELETE_SUCCESS_TEXT` |
| 修改成功 | 修改成功！ | `MESSAGE_EDIT_SUCCESS_TEXT` |
| 保存成功 | 保存成功 | `SAVE_SUCCESS` |
| 创建成功 | 创建成功 | `CREATE_SUCCESS` |
| 席位已创建 | 新增席位成功！ | `ADD_ROLE_SUCCESS` |
| 席位已删除 | 删除成功！ | `MESSAGE_DELETE_SUCCESS_TEXT` |
| 用户已删除 | 用户删除成功 | `USER_DELETE_SUCCESS` |
| 子角色已删除 | 子角色删除成功 | `SUB_ROLE_DELETE_SUCCESS` |
| 已解除关联 | 解除关联成功！ | `DISASSOCIATE_SUCCESS` |
| 配置组已创建 | 新增配置组成功 | `ADD_CONFIGMAP_SUCCESS` |
| 配置文件已保存 | 修改配置文件成功 | `EDIT_CONFIGMAP_FILE_SUCCESS` |
| 配置文件已删除 | 删除配置文件成功 | `DELETE_CONFIGMAP_FILE_SUCCESS` |
| 镜像包上传完成 | 上传成功，正在解析入库，您可以在上传记录中查看进度 | `RESTORE_IMAGE_SUCCESS` |
| 镜像已删除 | 删除成功！ | `MESSAGE_DELETE_SUCCESS_TEXT` |
| 备份任务已提交 | 备份数据成功 | `BACKUP_DATA_SUCCESS` |
| 业务数据备份已提交 | 备份业务数据成功 | `BACKUP_MYSQL_DATA_SUCCESS` |
| 重置任务已提交 | 重置数据成功 | `RESET_DATA_SUCCESS` |
| 同步任务已启动 | 同步已开始... | `SYNC_DATA_IN_PROCESS` |
| 节点已加入集群 | 添加节点成功 | `SUCCESSFULLY_ADDED_NODE` |
| etcd 节点已统一 | 统一集群Etcd成功 | `UNIFY_CLUSTER_ETCD_SUCCESS` |
| 节点组件重启指令已下发 | 正在重启服务器节点，请稍等 | `MESSAGE_RESTART_HOST_SUCCESS` |
| 镜像版本已切换 | 版本切换成功 | `VERSION_CHANGE_SUCCESS` |
| 服务创建任务已下发 | 创建服务成功 | `CREATE_SERVICE_SUCCESS` |
| 应用正在重启 | 应用正在重启中... | `APPLICATION_RESTARTING` |
| 白名单已添加 | 新增白名单成功 | `ADD_WHITE_LIST_SUCCESS` |
| 识别码已复制 | 复制成功 | 统一口吻（厂商无独立 key） |

### 5.3 错误提示

错误类 toast 不改写标题，而是在渲染时优先展示 `errorMessage(error)`：

```tsx
// ToastHost：有后端 msg 时，主文案 = msg
const hasErrorDetail = item.kind === 'error' && !!item.description
const message = hasErrorDetail ? item.description! : item.title
```

这与厂商「接口失败直接展示 `msg`」的行为一致；例如删除已关联的配置组时，会显示
`所选配置组已关联服务，不允许删除！`，而不是笼统的「删除失败」。

### 5.4 确认弹窗文案（全站 54 处按钮统一，38 处文案按厂商替换）

确认框统一为厂商结构：**黄色警告图标 + 16px 标题 + 14px 正文 + 居中「取消 / 确认」**；取消为蓝色描边，确认为蓝色实心。按钮文案不再用「删除 / 退出登录 / 解除关联 / 确定」等自定义词（全站 54 个确认框均已使用「取消 / 确认」）。

| 场景 | 对齐后的标题 | 对齐后的正文 |
|---|---|---|
| 注销登录 | 注销登录 | 确认注销登录？ |
| 删除用户（单个） | 删除用户 | 确认该用户删除? |
| 删除用户（批量） | 删除所选用户 | 确认删除所选用户？所选用户为：{list} |
| 删除席位 | 删除席位 | 确认删除该席位?删除之后席位将与用户和应用等解绑，可能导致用户无法登录系统。 |
| 删除子角色 | 删除角色 | 确认该子角色删除? / 确认删除所选子角色？所选角色为：{list} |
| 解除关联用户 | 解除关联用户 | 确认解除关联该用户?解除关联之后该用户将与席位解绑，用户将无法登陆该席位。 |
| 解除关联应用 | 解除关联应用 | 确认解除关联该应用?解除关联之后该应用将与席位解绑，席位下的用户将看不到该应用。 |
| 删除服务（单个/批量） | 删除服务 | 确认删除所选服务: {list} ? |
| 停止服务 | 停止服务 | 确认停止服务？若此服务已关联应用，停止服务后可能无法正常运行。 |
| 启动/重启服务 | 启动服务 / 重启服务 | 您是否确定启动此服务？ / 您是否确定重启此服务？ |
| 删除容器 | 删除容器 | 确认删除？此操作不可逆。 |
| 重新分配容器 | 重新分配容器 | 确认重新分配？此操作不可逆。 |
| 删除部署文件 | 删除部署文件 | 确认删除该部署文件？此操作不可逆。 |
| 删除配置文件 | 删除配置文件 | 确认是否删除配置文件{name}? |
| 删除配置组 | 删除配置组 | 确认是否删除配置组{name} + 批量删除注意事项（沿用上一轮） |
| 删除数据库/用户 | 删除数据库 / 删除数据库用户 | 确认删除数据库{name}? / 确认删除数据库用户{name}? |
| 删除镜像/标签 | 删除镜像 / 删除镜像标签 | 确认是否删除该镜像？… / 确认删除所选镜像标签？所选镜像标签为：{list} |
| 删除任务 | 删除任务 | 您是否确定删除此任务？ |
| 删除节点 | 删除节点 | 确定要删除该主机节点？ |
| 删除仓库组 | 删除仓库组 | 确认是否删除该仓库组？删除之后，某些服务可能将会无法重新启动！ |
| 删除白名单 | 删除白名单 | 确认删除路径「{path}」？删除后该路径将重新经过网关鉴权。 |
| 清除授权 | 清除授权 | 确认清除授权？ |
| 删除语言版本 | 删除语言版本 | 确认是否删除该语言版本？ |
| 取消授权 | 取消授权 | 您是否确认取消服务授权？取消授权后，会自动重启服务。 |
| 修改服务授权 | 服务授权 | 您是否确认修改服务授权？修改授权后，会自动重启已授权服务。 |
| 覆盖同步 | 覆盖同步 | 确认是否继续进行操作？若继续操作，服务器数据将会被源服务器数据覆盖 |

> 说明：厂商没有对应文案的确认框（如「保存服务配置」「切换运行模式」「统一 etcd」）保留了原来的业务说明，只把按钮统一成「取消 / 确认」。

![删除用户确认（厂商文案）](vendor/evidence/confirm-delete-user.png)

### 5.5 表单校验文案（通用口径已对齐）

本项目原有的校验文案与厂商重合度较高（例如「服务名称不能为空」「端口不能为空」「变量名长度在2~63个字符之间」本来就是厂商原文），本轮把明显不一致的通用口径改掉：

| 场景 | 旧文案 | 对齐后 | 厂商依据 |
|---|---|---|---|
| 用户密码长度 | 密码长度不能小于 6 位 | 密码长度须在6-36字符之间 | `PASSWORD_RULE_ERROR_MESSAGE` |
| 用户名特殊字符 | 用户名不允许包含特殊字符 | 不允许包含特殊字符 | `SPECIAL_CHAR_RULE` |
| YAML/内容为空 | YAML 内容不能为空 | 内容不能为空 | `CONTENT_NOT_EMPTY` |
| 备份未勾选 | 请选择需要备份的数据库 | 请先勾选要备份的数据 | `PLEASE_CHECK_THE_DATA_YOU_WANT_TO_BACK_UP_FIRST` |
| 白名单路径 | 路径必须以 / 开头 | 以/开头，由数字、字母、中划线、下划线组成！ | `PATH_RULE1` |
| 登录空值 | 请输入用户名与密码 | 账号不能为空 / 密码不能为空 | `ACCOUNT_NOT_EMPTY_TIP` / `VALIDATE_PASSWORD_NOT_EMPTY` |
| 终端表单 | 请输入主机地址 / 请输入 SSH 密码 | SSH主机不能为空 / SSH密码不能为空 | `node.terminal.host.required` / `node.terminal.password.required` |
| 终端连接失败 | SSH 终端连接失败，请检查凭据或网络。 | 无法访问SSH服务器 {host}:{port}，请检查网络和路由 | `node.terminal.ssh.host.unreachable` |
| 实时日志连接 | 实时日志连接失败，请确认 Pod 处于运行状态且网关支持 SockJS。 | 实时日志连接失败 | `REAL_TIME_LOG_CONNECT_FAILED` |
| 容器终端连接 | 容器终端连接失败，请确认 Pod 处于运行状态。 | 连接终端异常,请尝试重新连接 | `CONNECT_TERMINAL_ERROR_TRY_RECONNECT` |

其余字段级提示（占位符、长度、端口范围等）大部分本来就是厂商原文；剩余个别页面级提示后续按页面继续收口。

- 后端 961 条错误：已归档到 `docs/vendor-backend-prompts.md`，服务端返回什么就展示什么。

### 5.6 自研后端返回文案（本轮同步）

自研后端（5176 / 8080）里与厂商同义的校验和会话提示也按厂商原文改了：

| 位置 | 旧文案 | 对齐后 | 厂商依据 |
|---|---|---|---|
| 前端 401 拦截 / `AuthCaseImpl` / `JwtTokenIssuer` | 登录状态已失效，请重新登录 / 登录状态无效或已过期 | 没有登录或登录过期，请重新登录 | `user.not.logged.in.or.expired` |
| IAM 用户密码校验 | 密码长度需在 6-64 之间 | 密码长度须在6-36字符之间 | `PASSWORD_RULE_ERROR_MESSAGE` |
| 席位名称校验 | 角色名称不能为空 | 席位名称不能为空 | `ROLE_NAME_NOT_EMPTY` |
| 子角色名称校验 | 子角色名称不能为空 | 子角色名不能为空 | `SUB_ROLE_NAME_NOT_EMPTY` |
| 删除数据库（不存在） | 数据库不存在 | 该数据库不存在,无法删除! | `database.not.found.cannot.delete` |
| 查询数据库（不存在） | 数据库不存在: {name} | 未找到数据库 {name} ,请检查数据库是否存在 | `database.not.found` |

> 后端其余提示里有很多是自研能力说明（如「当前后端未提供镜像构建能力」），厂商没有对应 key，保留原样。

## 六、覆盖率总览

| 类别 | 数量 | 本轮状态 |
|---|---:|---|
| Toast 调用 | 346 | 124 个非错误标题中 114 个已归一化；10 个信息/警告保留原样 |
| 确认框 | 54 | 按钮 54/54 统一为取消、确认；38 处标题/正文按厂商原文 |
| 前端校验字符串 | 108 | 5 处通用口径修正；其余多数本身就是厂商原文 |
| 后端语言包 | 961 | 全量归档；6 条同义会话/IAM/数据库提示已对齐 |
| 通知组件 | 1 | 位置、宽度、字号、圆角、阴影、时长、动画与厂商一致 |

## 七、验证

- `npx tsc -b --noEmit` 通过；
- 1440×900 实测登录成功提示：`x=1032, y=24, w=384, h=84`，与厂商 notification 的 `x=1032, y=24, w=384` 一致；
- 浅色/深色两套主题截图：`docs/vendor/evidence/clone-notification-light.png`、`docs/vendor/evidence/clone-notification-dark.png`；
- 错误提示截图：`docs/vendor/evidence/clone-notification-error.png`；
- 确认弹窗实测：「注销登录」→ 标题「注销登录」/ 正文「确认注销登录？」/ 按钮「取消、确认」，见 `docs/vendor/evidence/confirm-logout.png`；「删除用户」见 `docs/vendor/evidence/confirm-delete-user.png`；
- 全站 54 个确认框按钮均为「取消 / 确认」；
- 11 个受影响页面 × 浅色/深色：`errors 0`；
- 文案归一化覆盖率：114/124 个非错误标题（10 个保留原样）。

浅色（与厂商同为右上角 384px 白卡）：

![浅色通知](vendor/evidence/clone-notification-light.png)

深色（同一套几何，跟随主题）：

![深色通知](vendor/evidence/clone-notification-dark.png)

错误提示（主文案直接展示后端/失败原因）：

![错误通知](vendor/evidence/clone-notification-error.png)

确认弹窗（标题 + 一句正文 + 取消/确认）：

![注销登录确认](vendor/evidence/confirm-logout.png)
