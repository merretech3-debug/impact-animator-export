--[[====================================================================
IMPACT ANIMATOR STUDIO IMPORTER v1.3.0
AVATAR + KEYFRAME REPAIR
==========================================================================

Backend is already set to:
https://impact-animator-export.onrender.com

FIXES:
✓ Rebuilds exported avatar from HumanoidDescription.
✓ Handles R6 and R15.
✓ Handles multiple historical keyframe schemas.
✓ Handles nested tracks per rig.
✓ Does NOT create an empty KeyframeSequence silently.
✓ Reports number of actual keyframes imported.
✓ Keeps rig pivots/spacing.

IMPORTANT:
Use a BRAND-NEW code generated after installing the V4.6 game patch.
====================================================================]]--

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local Selection = game:GetService("Selection")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local PLUGIN_VERSION = "1.3.0"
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
	"ImpactAnimatorImporterV130",
	DockWidgetPluginGuiInfo.new(
		Enum.InitialDockState.Float,
		false,
		false,
		480,
		360,
		400,
		300
	)
)

widget.Title = "Impact Animator Importer"

local root = Instance.new("Frame")
root.Size = UDim2.fromScale(1,1)
root.BackgroundColor3 = BG
root.BorderSizePixel = 0
root.Parent = widget

local pad = Instance.new("UIPadding")
pad.PaddingLeft = UDim.new(0,16)
pad.PaddingRight = UDim.new(0,16)
pad.PaddingTop = UDim.new(0,16)
pad.PaddingBottom = UDim.new(0,16)
pad.Parent = root

local layout = Instance.new("UIListLayout")
layout.Padding = UDim.new(0,10)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = root

local function rounded(x)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0,6)
	c.Parent = x

	local s = Instance.new("UIStroke")
	s.Color = BORDER
	s.Thickness = 1
	s.Parent = x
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

local subtitle = Instance.new("TextLabel")
subtitle.LayoutOrder = 2
subtitle.Size = UDim2.new(1,0,0,32)
subtitle.BackgroundTransparency = 1
subtitle.Text = "Imports avatar appearance + animation keyframes. Codes expire after 10 minutes."
subtitle.TextColor3 = MUTED
subtitle.TextSize = 11
subtitle.Font = Enum.Font.Gotham
subtitle.TextWrapped = true
subtitle.TextXAlignment = Enum.TextXAlignment.Left
subtitle.Parent = root

local codeBox = Instance.new("TextBox")
codeBox.LayoutOrder = 3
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
importButton.LayoutOrder = 4
importButton.Size = UDim2.new(1,0,0,44)
importButton.BackgroundColor3 = RED
importButton.BorderSizePixel = 0
importButton.Text = "IMPORT"
importButton.TextColor3 = WHITE
importButton.TextSize = 14
importButton.Font = Enum.Font.GothamBold
importButton.Parent = root
rounded(importButton)

local statusPanel = Instance.new("Frame")
statusPanel.LayoutOrder = 5
statusPanel.Size = UDim2.new(1,0,0,120)
statusPanel.BackgroundColor3 = PANEL
statusPanel.BorderSizePixel = 0
statusPanel.Parent = root
rounded(statusPanel)

local status = Instance.new("TextLabel")
status.Size = UDim2.new(1,-20,1,-16)
status.Position = UDim2.fromOffset(10,8)
status.BackgroundTransparency = 1
status.Text = "READY"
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

local function versionParts(v)
	local result = {}
	for n in tostring(v):gmatch("%d+") do
		table.insert(result,tonumber(n))
	end
	return result
end

local function newer(required,current)
	local a,b = versionParts(required),versionParts(current)

	for i=1,math.max(#a,#b) do
		local av,bv = a[i] or 0,b[i] or 0

		if av ~= bv then
			return av > bv
		end
	end

	return false
end

local function decodeSpecial(value)
	if type(value) ~= "table" then
		return value
	end

	if value.__type == "CFrame" then
		local a = value.components

		if type(a) == "table" and #a >= 12 then
			return CFrame.new(table.unpack(a,1,12))
		end

	elseif value.__type == "Color3" then
		return Color3.new(
			tonumber(value.r) or 0,
			tonumber(value.g) or 0,
			tonumber(value.b) or 0
		)
	end

	return value
end

local function arrayToCFrame(value)
	if typeof(value) == "CFrame" then
		return value
	end

	if type(value) ~= "table" then
		return CFrame.identity
	end

	if value.__type == "CFrame" then
		return decodeSpecial(value)
	end

	if value.components and #value.components >= 12 then
		return CFrame.new(table.unpack(value.components,1,12))
	end

	if #value >= 12 then
		return CFrame.new(table.unpack(value,1,12))
	end

	-- common serialized position + euler schema
	local px =
		tonumber(value.x or value.X or value.px or value.PX)
	local py =
		tonumber(value.y or value.Y or value.py or value.PY)
	local pz =
		tonumber(value.z or value.Z or value.pz or value.PZ)

	if px and py and pz then
		local rx = tonumber(value.rx or value.RX or 0) or 0
		local ry = tonumber(value.ry or value.RY or 0) or 0
		local rz = tonumber(value.rz or value.RZ or 0) or 0

		return CFrame.new(px,py,pz)
			* CFrame.Angles(
				math.rad(rx),
				math.rad(ry),
				math.rad(rz)
			)
	end

	return CFrame.identity
end

local function sanitize(name)
	return tostring(name or "Untitled")
		:gsub('[%c/\\:*?"<>|]',"_")
		:sub(1,60)
end

local function redeem(code)
	local response = HttpService:RequestAsync({
		Url =
			baseUrl()
			.. "/api/impact-animator/export/"
			.. HttpService:UrlEncode(code),

		Method = "GET",
	})

	if not response.Success then
		error(
			"HTTP "
			.. tostring(response.StatusCode)
			.. " while redeeming code."
		)
	end

	local decoded = HttpService:JSONDecode(response.Body)

	if not decoded.ok or type(decoded.export) ~= "table" then
		error(decoded.error or "Invalid relay response.")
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
			value = decodeSpecial(value)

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
	local serializedDescription =
		info.HumanoidDescription

	-- Prefer the exact exported applied description.
	if type(serializedDescription) == "table" then
		local desc = buildDescription(serializedDescription)

		local ok,result = pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			desc,
			rigType
		)

		desc:Destroy()

		if ok then
			rig = result
		end
	end

	-- Fallback to SourceUserId for old exports.
	if not rig and tonumber(info.SourceUserId) then
		local okDesc,desc = pcall(
			Players.GetHumanoidDescriptionFromUserId,
			Players,
			tonumber(info.SourceUserId)
		)

		if okDesc and desc then
			local okRig,result = pcall(
				Players.CreateHumanoidModelFromDescription,
				Players,
				desc,
				rigType
			)

			if okRig then
				rig = result
			end
		end
	end

	if not rig then
		local desc = Instance.new("HumanoidDescription")

		local ok,result = pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			desc,
			rigType
		)

		desc:Destroy()

		if ok then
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

local function jointChildPart(joint)
	if joint:IsA("Motor6D") then
		return joint.Part1
	end

	if joint:IsA("AnimationConstraint") then
		local a = joint.Attachment1
		return a and a.Parent or nil
	end
end

local function jointMap(rig)
	local map = {}

	for _, object in ipairs(rig:GetDescendants()) do
		if object:IsA("Motor6D")
			or object:IsA("AnimationConstraint")
		then
			map[object.Name] = object

			local child = jointChildPart(object)

			if child then
				-- Also map by limb name because older animator builds
				-- sometimes used limb names as track keys.
				map[child.Name] = object
			end
		end
	end

	return map
end

local function frameTime(frame, key)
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

	local value =
		frame.transform
		or frame.Transform
		or frame.cframe
		or frame.CFrame
		or frame.value
		or frame.Value
		or frame.cf
		or frame.CF

	return arrayToCFrame(value)
end

local function normalizeTrack(rawTrack)
	local frames = {}

	if type(rawTrack) ~= "table" then
		return frames
	end

	for key,frame in pairs(rawTrack) do
		if type(frame) == "table" then
			local t = frameTime(frame,key)

			if t then
				table.insert(frames,{
					t = t,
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

local function tracksForRig(allTracks, rigInfo)
	if type(allTracks) ~= "table" then
		return {}
	end

	-- Newer/multi-rig schemas.
	local names = {
		rigInfo.Name,
		rigInfo.DisplayName,
	}

	for _, name in ipairs(names) do
		if name and type(allTracks[name]) == "table" then
			return allTracks[name]
		end
	end

	-- Flat legacy schema.
	return allTracks
end

local function buildSequence(rig, allTracks, rigInfo, projectName)
	local sequence = Instance.new("KeyframeSequence")
	sequence.Name = sanitize(projectName .. "_" .. rig.Name)

	local sourceTracks =
		tracksForRig(allTracks,rigInfo)

	local joints = jointMap(rig)
	local normalized = {}
	local times = {}

	for trackName,rawTrack in pairs(sourceTracks) do
		if type(rawTrack) == "table"
			and joints[trackName]
		then
			local frames =
				normalizeTrack(rawTrack)

			if #frames > 0 then
				normalized[trackName] =
					frames

				for _,frame in ipairs(frames) do
					times[frame.t] = true
				end
			end
		end
	end

	local orderedTimes = {}

	for t in pairs(times) do
		table.insert(orderedTimes,t)
	end

	table.sort(orderedTimes)

	if #orderedTimes == 0 then
		sequence:Destroy()
		return nil,0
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

	local keyframeCount = 0

	for _,time in ipairs(orderedTimes) do
		local keyframe = Instance.new("Keyframe")
		keyframe.Time = time
		keyframe.Name = ("Frame_%.3f"):format(time)

		local posesAdded = 0

		for trackName,frames in pairs(normalized) do
			local joint = joints[trackName]

			if joint then
				local child = jointChildPart(joint)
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
		return nil,0
	end

	return sequence,keyframeCount
end

local function importPayload(payload)
	if payload.schema ~= "ImpactAnimatorExport" then
		error("Not an Impact Animator export.")
	end

	if newer(
		payload.requiredPluginVersion or "0.0.0",
		PLUGIN_VERSION
	) then
		error(
			"PLUGIN UPDATE REQUIRED\n"
			.. tostring(payload.requiredPluginVersion)
		)
	end

	ChangeHistoryService:SetWaypoint(
		"Before Impact Animator Import"
	)

	local project = Instance.new("Folder")
	project.Name = sanitize(
		payload.projectName or "Impact Animation"
	)
	project.Parent = workspace

	local rigsFolder = Instance.new("Folder")
	rigsFolder.Name = "Rigs"
	rigsFolder.Parent = project

	local savesFolder = Instance.new("Folder")
	savesFolder.Name = "#animsaves"
	savesFolder.Parent = project

	local rigCount = 0
	local sequenceCount = 0
	local totalKeyframes = 0

	for _,rigInfo in ipairs(payload.rigs or {}) do
		local rig = createRig(rigInfo)

		if rig then
			rig.Parent = rigsFolder
			rig:PivotTo(
				arrayToCFrame(rigInfo.Pivot)
			)

			rigCount += 1

			local sequence,keyframes =
				buildSequence(
					rig,
					payload.tracks or {},
					rigInfo,
					payload.projectName
						or "Animation"
				)

			if sequence then
				sequence.Parent = savesFolder
				sequenceCount += 1
				totalKeyframes += keyframes
			end
		end
	end

	Selection:Set({project})

	ChangeHistoryService:SetWaypoint(
		"Impact Animator Import"
	)

	return {
		project = project,
		rigCount = rigCount,
		sequenceCount = sequenceCount,
		totalKeyframes = totalKeyframes,
	}
end

importButton.MouseButton1Click:Connect(function()
	local code =
		codeBox.Text:
			upper():
			gsub("%s","")

	if not code:match("^IMP[A-Z0-9]+$") then
		status.Text =
			"INVALID CODE\nImpact Animator codes begin with IMP."
		status.TextColor3 = RED2
		return
	end

	importButton.Active = false
	importButton.Text = "IMPORTING..."
	status.Text = "Fetching export..."
	status.TextColor3 = RED

	local okRedeem,payload =
		pcall(redeem,code)

	if not okRedeem then
		status.Text =
			"IMPORT FAILED\n"
			.. tostring(payload)
		status.TextColor3 = RED2
		importButton.Text = "IMPORT"
		importButton.Active = true
		return
	end

	local okImport,result =
		pcall(importPayload,payload)

	if not okImport then
		status.Text =
			"IMPORT ERROR\n"
			.. tostring(result)
		status.TextColor3 = RED2
		importButton.Text = "IMPORT"
		importButton.Active = true
		return
	end

	if result.sequenceCount == 0 then
		status.Text =
			"RIG IMPORTED, BUT NO USABLE ANIMATION TRACKS WERE IN THIS EXPORT.\n\n"
			.. "Generate a NEW code after the V4.6 exporter patch."
		status.TextColor3 = RED2
	else
		status.Text =
			"IMPORT COMPLETE\n\n"
			.. tostring(result.rigCount)
			.. " rig(s)\n"
			.. tostring(result.sequenceCount)
			.. " animation save(s)\n"
			.. tostring(result.totalKeyframes)
			.. " keyframe(s)\n\nWorkspace > "
			.. result.project.Name
			.. " > #animsaves"
		status.TextColor3 = RED
	end

	importButton.Text = "IMPORT"
	importButton.Active = true
end)
