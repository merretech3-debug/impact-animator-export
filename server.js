--[[====================================================================
IMPACT ANIMATOR STUDIO IMPORTER v1.3.1
==========================================================================

BACKEND:
https://impact-animator-export.onrender.com

THIS UPDATE IS MADE FOR THE CURRENT V4.6 + V4.7 + V4.8 ANIMATOR BUILD.

FIXES / SUPPORT
---------------
✓ Imports the actual avatar HumanoidDescription when included.
✓ Falls back to SourceUserId for older exports.
✓ Imports rig pivots / multi-rig spacing.
✓ Reads BOTH:
    payload.tracks
    payload.savedAnimations
✓ Supports:
    Tracks[jointName] = {frames}
    Tracks[rigName][jointName] = {frames}
    SavedAnimations[rigName][jointName] = {frames}
✓ Supports keyframe fields:
    t / time / Time / frame / Frame
✓ Supports transforms:
    transform / Transform / cframe / CFrame / value / Value / cf / CF
✓ Supports 12-number CFrame arrays.
✓ Supports serialized {__type="CFrame",components={...}} CFrames.
✓ Creates REAL:
    KeyframeSequence
      -> Keyframe
          -> Pose
✓ Never silently creates an empty KeyframeSequence.
✓ Reports exactly how many rigs / animations / keyframes were imported.
✓ Detects plugin-version mismatch.
✓ Red/dark Impact UI.
✓ Better errors when export has no usable animation data.
✓ Keeps #animsaves folder.
✓ Imports each rig into Workspace > Project > Rigs.
✓ Imports each rig's animation separately.

IMPORTANT
---------
Generate a NEW IMP code after the newest game-side patches so the export
contains the newest SavedAnimations / avatar data.

====================================================================]]--

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local Selection = game:GetService("Selection")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local PLUGIN_VERSION = "1.3.1"
local BACKEND_BASE_URL = "https://impact-animator-export.onrender.com"

local RED = Color3.fromRGB(205,28,40)
local RED2 = Color3.fromRGB(239,39,55)
local BG = Color3.fromRGB(17,17,20)
local PANEL = Color3.fromRGB(25,25,30)
local INPUT = Color3.fromRGB(34,34,40)
local WHITE = Color3.fromRGB(244,244,247)
local MUTED = Color3.fromRGB(165,165,176)
local BORDER = Color3.fromRGB(58,58,68)

local toolbar = plugin:CreateToolbar("Impact Animator")

local openButton = toolbar:CreateButton(
	"Impact Animator Importer",
	"Import an IMP animation code",
	""
)

local widget = plugin:CreateDockWidgetPluginGui(
	"ImpactAnimatorImporterV131",
	DockWidgetPluginGuiInfo.new(
		Enum.InitialDockState.Float,
		false,
		false,
		500,
		380,
		410,
		310
	)
)

widget.Title = "Impact Animator Importer"

local root = Instance.new("Frame")
root.Size = UDim2.fromScale(1,1)
root.BackgroundColor3 = BG
root.BorderSizePixel = 0
root.Parent = widget

local padding = Instance.new("UIPadding")
padding.PaddingLeft = UDim.new(0,16)
padding.PaddingRight = UDim.new(0,16)
padding.PaddingTop = UDim.new(0,16)
padding.PaddingBottom = UDim.new(0,16)
padding.Parent = root

local list = Instance.new("UIListLayout")
list.Padding = UDim.new(0,10)
list.SortOrder = Enum.SortOrder.LayoutOrder
list.Parent = root

local function rounded(object)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0,6)
	corner.Parent = object

	local stroke = Instance.new("UIStroke")
	stroke.Color = BORDER
	stroke.Thickness = 1
	stroke.Parent = object
end

local title = Instance.new("TextLabel")
title.LayoutOrder = 1
title.Size = UDim2.new(1,0,0,34)
title.BackgroundTransparency = 1
title.Text = "IMPACT ANIMATOR IMPORTER"
title.TextColor3 = RED
title.TextSize = 19
title.Font = Enum.Font.GothamBold
title.TextXAlignment = Enum.TextXAlignment.Left
title.Parent = root

local versionLabel = Instance.new("TextLabel")
versionLabel.LayoutOrder = 2
versionLabel.Size = UDim2.new(1,0,0,20)
versionLabel.BackgroundTransparency = 1
versionLabel.Text = "PLUGIN v" .. PLUGIN_VERSION
versionLabel.TextColor3 = RED2
versionLabel.TextSize = 10
versionLabel.Font = Enum.Font.GothamBold
versionLabel.TextXAlignment = Enum.TextXAlignment.Left
versionLabel.Parent = root

local subtitle = Instance.new("TextLabel")
subtitle.LayoutOrder = 3
subtitle.Size = UDim2.new(1,0,0,34)
subtitle.BackgroundTransparency = 1
subtitle.Text =
	"Paste your IMP code. Imports avatar appearance, rig spacing, and real animation keyframes."
subtitle.TextColor3 = MUTED
subtitle.TextSize = 11
subtitle.Font = Enum.Font.Gotham
subtitle.TextWrapped = true
subtitle.TextXAlignment = Enum.TextXAlignment.Left
subtitle.Parent = root

local codeBox = Instance.new("TextBox")
codeBox.LayoutOrder = 4
codeBox.Size = UDim2.new(1,0,0,46)
codeBox.BackgroundColor3 = INPUT
codeBox.BorderSizePixel = 0
codeBox.PlaceholderText = "IMPXXXXXXXX"
codeBox.PlaceholderColor3 = Color3.fromRGB(115,115,126)
codeBox.Text = ""
codeBox.TextColor3 = WHITE
codeBox.TextSize = 15
codeBox.Font = Enum.Font.Code
codeBox.ClearTextOnFocus = false
codeBox.TextXAlignment = Enum.TextXAlignment.Center
codeBox.Parent = root
rounded(codeBox)

local importButton = Instance.new("TextButton")
importButton.LayoutOrder = 5
importButton.Size = UDim2.new(1,0,0,44)
importButton.BackgroundColor3 = RED
importButton.BorderSizePixel = 0
importButton.Text = "IMPORT"
importButton.TextColor3 = WHITE
importButton.TextSize = 14
importButton.Font = Enum.Font.GothamBold
importButton.AutoButtonColor = true
importButton.Parent = root
rounded(importButton)

local statusPanel = Instance.new("Frame")
statusPanel.LayoutOrder = 6
statusPanel.Size = UDim2.new(1,0,0,130)
statusPanel.BackgroundColor3 = PANEL
statusPanel.BorderSizePixel = 0
statusPanel.Parent = root
rounded(statusPanel)

local status = Instance.new("TextLabel")
status.Size = UDim2.new(1,-20,1,-16)
status.Position = UDim2.fromOffset(10,8)
status.BackgroundTransparency = 1
status.Text = "READY • Codes expire after 10 minutes."
status.TextColor3 = RED
status.TextSize = 11
status.Font = Enum.Font.GothamBold
status.TextWrapped = true
status.TextXAlignment = Enum.TextXAlignment.Left
status.TextYAlignment = Enum.TextYAlignment.Top
status.Parent = statusPanel

openButton.Click:Connect(function()
	widget.Enabled = not widget.Enabled
end)

local function baseUrl()
	return BACKEND_BASE_URL:gsub("/+$","")
end

local function versionParts(version)
	local result = {}

	for number in tostring(version):gmatch("%d+") do
		table.insert(result, tonumber(number))
	end

	return result
end

local function requiredIsNewer(required,current)
	local a = versionParts(required)
	local b = versionParts(current)

	for i=1,math.max(#a,#b) do
		local av = a[i] or 0
		local bv = b[i] or 0

		if av ~= bv then
			return av > bv
		end
	end

	return false
end

local function sanitize(name)
	return tostring(name or "Untitled")
		:gsub('[%c/\\:*?"<>|]',"_")
		:sub(1,60)
end

local function arrayToCFrame(value)
	if typeof(value) == "CFrame" then
		return value
	end

	if type(value) ~= "table" then
		return CFrame.identity
	end

	if value.__type == "CFrame"
		and type(value.components) == "table"
		and #value.components >= 12
	then
		return CFrame.new(
			table.unpack(value.components,1,12)
		)
	end

	if type(value.components) == "table"
		and #value.components >= 12
	then
		return CFrame.new(
			table.unpack(value.components,1,12)
		)
	end

	if #value >= 12 then
		return CFrame.new(
			table.unpack(value,1,12)
		)
	end

	local x = tonumber(value.x or value.X or value.px)
	local y = tonumber(value.y or value.Y or value.py)
	local z = tonumber(value.z or value.Z or value.pz)

	if x and y and z then
		local rx = tonumber(value.rx or value.RX or 0) or 0
		local ry = tonumber(value.ry or value.RY or 0) or 0
		local rz = tonumber(value.rz or value.RZ or 0) or 0

		return CFrame.new(x,y,z)
			* CFrame.Angles(
				math.rad(rx),
				math.rad(ry),
				math.rad(rz)
			)
	end

	return CFrame.identity
end

local function decodeColor(value)
	if typeof(value) == "Color3" then
		return value
	end

	if type(value) == "table" then
		if value.__type == "Color3" then
			return Color3.new(
				tonumber(value.r) or 0,
				tonumber(value.g) or 0,
				tonumber(value.b) or 0
			)
		end
	end

	return value
end

local function redeemCode(code)
	local response = HttpService:RequestAsync({
		Url =
			baseUrl()
			.. "/api/impact-animator/export/"
			.. HttpService:UrlEncode(code),

		Method = "GET",
	})

	if response.StatusCode == 404 then
		error(
			"CODE NOT FOUND OR EXPIRED\n\n"
			.. "Generate a new IMP code in-game and try again."
		)
	end

	if not response.Success then
		error(
			"Relay returned HTTP "
			.. tostring(response.StatusCode)
			.. "."
		)
	end

	local decoded = HttpService:JSONDecode(response.Body)

	if decoded.ok ~= true
		or type(decoded.export) ~= "table"
	then
		error(
			decoded.error
			or "Invalid export response."
		)
	end

	return decoded.export
end

local DESCRIPTION_PROPERTIES = {
	"Shirt","Pants","GraphicTShirt",
	"Face","Head","Torso","LeftArm","RightArm","LeftLeg","RightLeg",

	"BackAccessory","FaceAccessory","FrontAccessory","HairAccessory",
	"HatAccessory","NeckAccessory","ShouldersAccessory","WaistAccessory",

	"JacketAccessory","SweaterAccessory","ShortsAccessory",
	"LeftShoeAccessory","RightShoeAccessory","DressSkirtAccessory",
	"TShirtAccessory","ShirtAccessory","PantsAccessory",

	"BodyTypeScale","DepthScale","HeadScale","HeightScale",
	"ProportionScale","WidthScale",

	"HeadColor","TorsoColor","LeftArmColor","RightArmColor",
	"LeftLegColor","RightLegColor",
}

local function buildDescription(serialized)
	local desc = Instance.new("HumanoidDescription")

	if type(serialized) ~= "table" then
		return desc
	end

	for _, property in ipairs(DESCRIPTION_PROPERTIES) do
		local value = serialized[property]

		if value ~= nil then
			value = decodeColor(value)

			pcall(function()
				desc[property] = value
			end)
		end
	end

	return desc
end

local function createRig(info)
	local rigType =
		info.RigType == "R6"
		and Enum.HumanoidRigType.R6
		or Enum.HumanoidRigType.R15

	local rig

	if type(info.HumanoidDescription) == "table" then
		local description =
			buildDescription(
				info.HumanoidDescription
			)

		local ok,result = pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			description,
			rigType
		)

		description:Destroy()

		if ok then
			rig = result
		end
	end

	if not rig and tonumber(info.SourceUserId) then
		local okDescription,description = pcall(
			Players.GetHumanoidDescriptionFromUserId,
			Players,
			tonumber(info.SourceUserId)
		)

		if okDescription and description then
			local okRig,result = pcall(
				Players.CreateHumanoidModelFromDescription,
				Players,
				description,
				rigType
			)

			if okRig then
				rig = result
			end
		end
	end

	if not rig then
		local description = Instance.new("HumanoidDescription")

		local okRig,result = pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			description,
			rigType
		)

		description:Destroy()

		if okRig then
			rig = result
		end
	end

	if not rig then
		return nil
	end

	rig.Name =
		sanitize(
			info.DisplayName
			or info.Name
			or "Rig"
		)

	rig:PivotTo(
		arrayToCFrame(info.Pivot)
	)

	return rig
end

local function childPartFromJoint(joint)
	if joint:IsA("Motor6D") then
		return joint.Part1
	end

	if joint:IsA("AnimationConstraint") then
		local attachment = joint.Attachment1
		return attachment and attachment.Parent or nil
	end
end

local function buildJointMap(rig)
	local map = {}

	for _, object in ipairs(rig:GetDescendants()) do
		if object:IsA("Motor6D")
			or object:IsA("AnimationConstraint")
		then
			map[object.Name] = object

			local child = childPartFromJoint(object)

			if child then
				map[child.Name] = object
			end
		end
	end

	return map
end

local function frameTime(frame,key)
	if type(frame) ~= "table" then
		return tonumber(key)
	end

	return tonumber(
		frame.t
		or frame.time
		or frame.Time
		or frame.frame
		or frame.Frame
		or key
	)
end

local function frameTransform(frame)
	if type(frame) ~= "table" then
		return CFrame.identity
	end

	return arrayToCFrame(
		frame.transform
		or frame.Transform
		or frame.cframe
		or frame.CFrame
		or frame.value
		or frame.Value
		or frame.cf
		or frame.CF
	)
end

local function normalizeTrack(raw)
	local frames = {}

	if type(raw) ~= "table" then
		return frames
	end

	for key,frame in pairs(raw) do
		if type(frame) == "table" then
			local time = frameTime(frame,key)

			if time then
				table.insert(frames,{
					t = time,
					transform = frameTransform(frame),
				})
			end
		end
	end

	table.sort(frames,function(a,b)
		return a.t < b.t
	end)

	return frames
end

local function chooseRigTracks(payload,rigInfo)
	local allTracks =
		type(payload.tracks) == "table"
		and payload.tracks
		or {}

	local saved =
		type(payload.savedAnimations) == "table"
		and payload.savedAnimations
		or {}

	local candidates = {
		rigInfo.Name,
		rigInfo.DisplayName,
	}

	-- Highest priority: SavedAnimations per rig.
	for _,name in ipairs(candidates) do
		if name and type(saved[name]) == "table" then
			return saved[name],"savedAnimations"
		end
	end

	-- Next: nested Tracks per rig.
	for _,name in ipairs(candidates) do
		if name and type(allTracks[name]) == "table" then
			return allTracks[name],"tracks-per-rig"
		end
	end

	-- Legacy flat Tracks.
	return allTracks,"flat-tracks"
end

local function buildSequence(payload,rig,rigInfo)
	local sourceTracks,sourceKind =
		chooseRigTracks(payload,rigInfo)

	local joints = buildJointMap(rig)

	local normalized = {}
	local times = {}

	for trackName,rawTrack in pairs(sourceTracks) do
		if joints[trackName]
			and type(rawTrack) == "table"
		then
			local frames = normalizeTrack(rawTrack)

			if #frames > 0 then
				normalized[trackName] = frames

				for _,frame in ipairs(frames) do
					times[frame.t] = true
				end
			end
		end
	end

	local ordered = {}

	for time in pairs(times) do
		table.insert(ordered,time)
	end

	table.sort(ordered)

	if #ordered == 0 then
		return nil,0,sourceKind
	end

	local function frameAtOrBefore(frames,time)
		local chosen = frames[1]

		for _,frame in ipairs(frames) do
			if frame.t <= time then
				chosen = frame
			else
				break
			end
		end

		return chosen
	end

	local sequence = Instance.new("KeyframeSequence")

	sequence.Name =
		sanitize(
			(payload.projectName or "Animation")
			.. "_"
			.. rig.Name
		)

	sequence.Loop = payload.looped == true

	local keyframeCount = 0

	for _,time in ipairs(ordered) do
		local keyframe = Instance.new("Keyframe")
		keyframe.Name = ("Frame_%.3f"):format(time)
		keyframe.Time = time

		local posesAdded = 0

		for trackName,frames in pairs(normalized) do
			local joint = joints[trackName]

			if joint then
				local child = childPartFromJoint(joint)
				local frame = frameAtOrBefore(frames,time)

				if child and frame then
					local pose = Instance.new("Pose")
					pose.Name = child.Name
					pose.CFrame = frame.transform
					pose.Weight = 1
					pose.Parent = keyframe

					posesAdded += 1
				end
			end
		end

		if posesAdded > 0 then
			keyframe.Parent = sequence
			keyframeCount += 1
		else
			keyframe:Destroy()
		end
	end

	if keyframeCount == 0 then
		sequence:Destroy()
		return nil,0,sourceKind
	end

	return sequence,keyframeCount,sourceKind
end

local function importPayload(payload)
	if payload.schema ~= "ImpactAnimatorExport" then
		error("This is not an Impact Animator export.")
	end

	if requiredIsNewer(
		payload.requiredPluginVersion or "0.0.0",
		PLUGIN_VERSION
	) then
		error(
			"PLUGIN UPDATE REQUIRED\n\n"
			.. "Export requires v"
			.. tostring(payload.requiredPluginVersion)
			.. "\nInstalled: v"
			.. PLUGIN_VERSION
		)
	end

	ChangeHistoryService:SetWaypoint(
		"Before Impact Animator Import"
	)

	local projectFolder = Instance.new("Folder")
	projectFolder.Name =
		sanitize(
			payload.projectName
			or "Impact Animation"
		)
	projectFolder.Parent = workspace

	local rigsFolder = Instance.new("Folder")
	rigsFolder.Name = "Rigs"
	rigsFolder.Parent = projectFolder

	local savesFolder = Instance.new("Folder")
	savesFolder.Name = "#animsaves"
	savesFolder.Parent = projectFolder

	local rigCount = 0
	local animationCount = 0
	local totalKeyframes = 0
	local sourcesUsed = {}

	for _,rigInfo in ipairs(payload.rigs or {}) do
		local rig = createRig(rigInfo)

		if rig then
			rig.Parent = rigsFolder
			rig:PivotTo(
				arrayToCFrame(rigInfo.Pivot)
			)

			rigCount += 1

			local sequence,keyframes,sourceKind =
				buildSequence(
					payload,
					rig,
					rigInfo
				)

			if sequence then
				sequence.Parent = savesFolder
				animationCount += 1
				totalKeyframes += keyframes
				sourcesUsed[sourceKind] = true
			end
		end
	end

	Selection:Set({projectFolder})

	ChangeHistoryService:SetWaypoint(
		"Impact Animator Import"
	)

	local sourceNames = {}

	for sourceName in pairs(sourcesUsed) do
		table.insert(sourceNames,sourceName)
	end

	table.sort(sourceNames)

	return {
		folder = projectFolder,
		rigs = rigCount,
		animations = animationCount,
		keyframes = totalKeyframes,
		sources = sourceNames,
	}
end

importButton.MouseButton1Click:Connect(function()
	local code =
		codeBox.Text
			:upper()
			:gsub("%s","")

	if not code:match("^IMP[A-Z0-9]+$") then
		status.Text =
			"INVALID CODE\n\n"
			.. "Impact Animator export codes start with IMP."
		status.TextColor3 = RED2
		return
	end

	importButton.Active = false
	importButton.Text = "IMPORTING..."
	status.Text = "Fetching animation export..."
	status.TextColor3 = RED

	local okRedeem,payload =
		pcall(
			redeemCode,
			code
		)

	if not okRedeem then
		status.Text =
			"IMPORT FAILED\n\n"
			.. tostring(payload)
		status.TextColor3 = RED2
		importButton.Text = "IMPORT"
		importButton.Active = true
		return
	end

	local okImport,result =
		pcall(
			importPayload,
			payload
		)

	if not okImport then
		status.Text =
			"IMPORT ERROR\n\n"
			.. tostring(result)
		status.TextColor3 = RED2
		importButton.Text = "IMPORT"
		importButton.Active = true
		return
	end

	if result.animations == 0 then
		status.Text =
			"RIG IMPORTED, BUT NO USABLE KEYFRAMES WERE FOUND.\n\n"
			.. "Generate a NEW IMP code after the latest animator patches."
		status.TextColor3 = RED2
	else
		local sources =
			#result.sources > 0
			and table.concat(result.sources,", ")
			or "unknown"

		status.Text =
			"IMPORT COMPLETE\n\n"
			.. tostring(result.rigs)
			.. " rig(s)\n"
			.. tostring(result.animations)
			.. " animation save(s)\n"
			.. tostring(result.keyframes)
			.. " keyframe(s)\n"
			.. "Source: "
			.. sources
			.. "\n\nWorkspace > "
			.. result.folder.Name
			.. " > #animsaves"

		status.TextColor3 = RED
	end

	importButton.Text = "IMPORT"
	importButton.Active = true
end)

status.Text =
	"READY • v"
	.. PLUGIN_VERSION
	.. "\nBackend: impact-animator-export.onrender.com"
