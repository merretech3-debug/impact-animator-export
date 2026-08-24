--[[====================================================================
IMPACT ANIMATOR STUDIO IMPORTER v1.5.1
MULTI-RIG CLIENT-CANONICAL IMPORTER
==========================================================================

BACKEND:
https://impact-animator-export.onrender.com

V5.3 PAYLOAD:
payload.rigs[i] = {
    avatar information,
    Pivot,
    Animation = canonical KeyframeSequence table
}

This is deliberately per-rig so:
- multiple rigs work
- duplicate names do not mix animation data
- each imported avatar receives exactly its own animation

====================================================================]]--

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local Selection = game:GetService("Selection")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local PLUGIN_VERSION = "1.5.1"
local BACKEND_BASE_URL = "https://impact-animator-export.onrender.com"

local RED=Color3.fromRGB(205,28,40)
local RED2=Color3.fromRGB(239,39,55)
local BG=Color3.fromRGB(17,17,20)
local PANEL=Color3.fromRGB(25,25,30)
local INPUT=Color3.fromRGB(34,34,40)
local WHITE=Color3.fromRGB(244,244,247)
local MUTED=Color3.fromRGB(165,165,176)
local BORDER=Color3.fromRGB(58,58,68)

local toolbar=plugin:CreateToolbar("Impact Animator")
local openButton=toolbar:CreateButton(
	"Impact Animator Importer",
	"Import an IMP animation code",
	""
)

local widget=plugin:CreateDockWidgetPluginGui(
	"ImpactAnimatorImporterV151",
	DockWidgetPluginGuiInfo.new(
		Enum.InitialDockState.Float,
		false,false,
		520,410,
		430,330
	)
)

widget.Title="Impact Animator Importer"

local root=Instance.new("Frame")
root.Size=UDim2.fromScale(1,1)
root.BackgroundColor3=BG
root.BorderSizePixel=0
root.Parent=widget

local pad=Instance.new("UIPadding")
pad.PaddingLeft=UDim.new(0,16)
pad.PaddingRight=UDim.new(0,16)
pad.PaddingTop=UDim.new(0,16)
pad.PaddingBottom=UDim.new(0,16)
pad.Parent=root

local layout=Instance.new("UIListLayout")
layout.Padding=UDim.new(0,10)
layout.SortOrder=Enum.SortOrder.LayoutOrder
layout.Parent=root

local function rounded(o)
	local c=Instance.new("UICorner")
	c.CornerRadius=UDim.new(0,6)
	c.Parent=o

	local s=Instance.new("UIStroke")
	s.Color=BORDER
	s.Thickness=1
	s.Parent=o
end

local title=Instance.new("TextLabel")
title.LayoutOrder=1
title.Size=UDim2.new(1,0,0,34)
title.BackgroundTransparency=1
title.Text="IMPACT ANIMATOR IMPORTER"
title.TextColor3=RED
title.TextSize=19
title.Font=Enum.Font.GothamBold
title.TextXAlignment=Enum.TextXAlignment.Left
title.Parent=root

local version=Instance.new("TextLabel")
version.LayoutOrder=2
version.Size=UDim2.new(1,0,0,20)
version.BackgroundTransparency=1
version.Text="v1.5.1 • MULTI-RIG CANONICAL"
version.TextColor3=RED2
version.TextSize=10
version.Font=Enum.Font.GothamBold
version.TextXAlignment=Enum.TextXAlignment.Left
version.Parent=root

local info=Instance.new("TextLabel")
info.LayoutOrder=3
info.Size=UDim2.new(1,0,0,38)
info.BackgroundTransparency=1
info.Text="Imports each avatar, its position, and its own real KeyframeSequence."
info.TextColor3=MUTED
info.TextSize=11
info.Font=Enum.Font.Gotham
info.TextWrapped=true
info.TextXAlignment=Enum.TextXAlignment.Left
info.Parent=root

local codeBox=Instance.new("TextBox")
codeBox.LayoutOrder=4
codeBox.Size=UDim2.new(1,0,0,46)
codeBox.BackgroundColor3=INPUT
codeBox.BorderSizePixel=0
codeBox.PlaceholderText="IMPXXXXXXXX"
codeBox.Text=""
codeBox.TextColor3=WHITE
codeBox.TextSize=15
codeBox.Font=Enum.Font.Code
codeBox.ClearTextOnFocus=false
codeBox.TextXAlignment=Enum.TextXAlignment.Center
codeBox.Parent=root
rounded(codeBox)

local importButton=Instance.new("TextButton")
importButton.LayoutOrder=5
importButton.Size=UDim2.new(1,0,0,44)
importButton.BackgroundColor3=RED
importButton.BorderSizePixel=0
importButton.Text="IMPORT"
importButton.TextColor3=WHITE
importButton.TextSize=14
importButton.Font=Enum.Font.GothamBold
importButton.Parent=root
rounded(importButton)

local statusPanel=Instance.new("Frame")
statusPanel.LayoutOrder=6
statusPanel.Size=UDim2.new(1,0,0,150)
statusPanel.BackgroundColor3=PANEL
statusPanel.BorderSizePixel=0
statusPanel.Parent=root
rounded(statusPanel)

local status=Instance.new("TextLabel")
status.Size=UDim2.new(1,-20,1,-16)
status.Position=UDim2.fromOffset(10,8)
status.BackgroundTransparency=1
status.Text="READY • Use a new V5.3 export code."
status.TextColor3=RED
status.TextSize=11
status.Font=Enum.Font.GothamBold
status.TextWrapped=true
status.TextXAlignment=Enum.TextXAlignment.Left
status.TextYAlignment=Enum.TextYAlignment.Top
status.Parent=statusPanel

openButton.Click:Connect(function()
	widget.Enabled=not widget.Enabled
end)

local function baseUrl()
	return BACKEND_BASE_URL:gsub("/+$","")
end

local function parts(v)
	local out={}
	for n in tostring(v):gmatch("%d+") do
		table.insert(out,tonumber(n))
	end
	return out
end

local function newer(required,current)
	local a,b=parts(required),parts(current)

	for i=1,math.max(#a,#b) do
		local x,y=a[i] or 0,b[i] or 0

		if x~=y then
			return x>y
		end
	end

	return false
end

local function sanitize(name)
	return tostring(name or "Untitled")
		:gsub('[%c/\\:*?"<>|]',"_")
		:sub(1,60)
end

local function cf(a)
	if type(a)=="table" and #a>=12 then
		return CFrame.new(table.unpack(a,1,12))
	end

	return CFrame.identity
end

local function decodeColor(value)
	if type(value)=="table"
		and value.__type=="Color3"
	then
		return Color3.new(
			tonumber(value.r) or 0,
			tonumber(value.g) or 0,
			tonumber(value.b) or 0
		)
	end

	return value
end

local function redeem(code)
	local response=HttpService:RequestAsync({
		Url=
			baseUrl()
			.."/api/impact-animator/export/"
			..HttpService:UrlEncode(code),

		Method="GET",
	})

	if not response.Success then
		error(
			"Relay HTTP "
			..tostring(response.StatusCode)
			..". Code may be expired."
		)
	end

	local decoded=HttpService:JSONDecode(response.Body)

	if decoded.ok~=true
		or type(decoded.export)~="table"
	then
		error(
			decoded.error
			or "Invalid relay payload."
		)
	end

	return decoded.export
end

local DESC_PROPS={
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

local function makeDescription(data)
	local description=Instance.new("HumanoidDescription")

	for _,property in ipairs(DESC_PROPS) do
		if data and data[property]~=nil then
			local value=decodeColor(data[property])

			pcall(function()
				description[property]=value
			end)
		end
	end

	return description
end

local function createRig(info)
	local rigType=
		info.RigType=="R6"
		and Enum.HumanoidRigType.R6
		or Enum.HumanoidRigType.R15

	local rig

	if type(info.HumanoidDescription)=="table" then
		local description=
			makeDescription(
				info.HumanoidDescription
			)

		local ok,result=pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			description,
			rigType
		)

		description:Destroy()

		if ok then
			rig=result
		end
	end

	if not rig and tonumber(info.SourceUserId) then
		local ok,description=pcall(
			Players.GetHumanoidDescriptionFromUserId,
			Players,
			tonumber(info.SourceUserId)
		)

		if ok and description then
			local ok2,result=pcall(
				Players.CreateHumanoidModelFromDescription,
				Players,
				description,
				rigType
			)

			if ok2 then
				rig=result
			end
		end
	end

	if not rig then
		local description=
			Instance.new(
				"HumanoidDescription"
			)

		local ok,result=pcall(
			Players.CreateHumanoidModelFromDescription,
			Players,
			description,
			rigType
		)

		description:Destroy()

		if ok then
			rig=result
		end
	end

	if not rig then
		return nil
	end

	rig.Name=
		sanitize(
			info.DisplayName
			or info.Name
			or "Rig"
		)

	rig:PivotTo(
		cf(info.Pivot)
	)

	return rig
end

local function enumPoseStyle(name)
	local ok,value=pcall(function()
		return Enum.PoseEasingStyle[name]
	end)

	return
		ok and value
		or Enum.PoseEasingStyle.Linear
end

local function enumPoseDirection(name)
	local ok,value=pcall(function()
		return Enum.PoseEasingDirection[name]
	end)

	return
		ok and value
		or Enum.PoseEasingDirection.InOut
end

local function buildPose(data)
	local pose=Instance.new("Pose")

	pose.Name=tostring(data.name or "Pose")
	pose.CFrame=cf(data.cframe)
	pose.Weight=tonumber(data.weight) or 1
	pose.EasingStyle=enumPoseStyle(data.easingStyle)
	pose.EasingDirection=enumPoseDirection(data.easingDirection)

	for _,childData in ipairs(data.children or {}) do
		pose:AddSubPose(
			buildPose(childData)
		)
	end

	return pose
end

local function enumPriority(name)
	local ok,value=pcall(function()
		return Enum.AnimationPriority[name]
	end)

	return
		ok and value
		or Enum.AnimationPriority.Action
end

local function buildSequence(animation,fallbackName)
	if type(animation)~="table"
		or type(animation.keyframes)~="table"
		or #animation.keyframes<1
	then
		return nil,0,0
	end

	local sequence=Instance.new("KeyframeSequence")
	sequence.Name=sanitize(animation.name or fallbackName or "Animation")
	sequence.Loop=animation.looped==true
	sequence.Priority=enumPriority(animation.priority)

	local keyframes=0
	local poses=0

	local function countPose(data)
		poses+=1

		for _,child in ipairs(data.children or {}) do
			countPose(child)
		end
	end

	for _,frameData in ipairs(animation.keyframes) do
		local keyframe=Instance.new("Keyframe")
		keyframe.Time=tonumber(frameData.time) or 0
		keyframe.Name=tostring(
			frameData.name
			or ("Frame_%.3f"):format(keyframe.Time)
		)

		for _,poseData in ipairs(frameData.poses or {}) do
			keyframe:AddPose(
				buildPose(poseData)
			)

			countPose(poseData)
		end

		for _,markerData in ipairs(frameData.markers or {}) do
			local marker=Instance.new("KeyframeMarker")
			marker.Name=tostring(markerData.name or "Marker")
			marker.Value=markerData.value
			keyframe:AddMarker(marker)
		end

		if #keyframe:GetChildren()>0 then
			sequence:AddKeyframe(keyframe)
			keyframes+=1
		else
			keyframe:Destroy()
		end
	end

	if keyframes<1 or poses<1 then
		sequence:Destroy()
		return nil,0,0
	end

	return sequence,keyframes,poses
end

local function uniqueChildName(parent,base)
	local name=base
	local index=2

	while parent:FindFirstChild(name) do
		name=base.." "..index
		index+=1
	end

	return name
end

local function importPayload(payload)
	if payload.schema~="ImpactAnimatorExport" then
		error("Not an Impact Animator export.")
	end

	if newer(
		payload.requiredPluginVersion or "0.0.0",
		PLUGIN_VERSION
	) then
		error(
			"PLUGIN UPDATE REQUIRED\n"
			.."Requires v"
			..tostring(payload.requiredPluginVersion)
			.."\nInstalled v"
			..PLUGIN_VERSION
		)
	end

	if tonumber(payload.schemaVersion)~=7 then
		error(
			"This importer expects the V5.3 client-canonical export format."
		)
	end

	if type(payload.rigs)~="table"
		or #payload.rigs<1
	then
		error("Export contains no rigs.")
	end

	ChangeHistoryService:SetWaypoint(
		"Before Impact Animator Import"
	)

	local project=Instance.new("Folder")
	project.Name=sanitize(
		payload.projectName
		or "Impact Animation"
	)
	project.Parent=workspace

	local rigsFolder=Instance.new("Folder")
	rigsFolder.Name="Rigs"
	rigsFolder.Parent=project

	local saves=Instance.new("Folder")
	saves.Name="#animsaves"
	saves.Parent=project

	local rigCount=0
	local sequenceCount=0
	local keyframeCount=0
	local poseCount=0

	for index,rigInfo in ipairs(payload.rigs) do
		local rig=createRig(rigInfo)

		if not rig then
			error(
				"Could not reconstruct rig #"
				..tostring(index)
			)
		end

		rig.Name=
			uniqueChildName(
				rigsFolder,
				rig.Name
			)

		rig.Parent=rigsFolder
		rig:PivotTo(cf(rigInfo.Pivot))
		rigCount+=1

		local sequence,k,p=
			buildSequence(
				rigInfo.Animation,
				(payload.projectName or "Animation")
				.."_"
				..rig.Name
			)

		if not sequence then
			error(
				"Rig "
				..rig.Name
				.." had no usable canonical animation."
			)
		end

		sequence.Name=
			uniqueChildName(
				saves,
				sequence.Name
			)

		sequence.Parent=saves
		sequenceCount+=1
		keyframeCount+=k
		poseCount+=p

		-- Helpful association metadata.
		sequence:SetAttribute(
			"ImpactRigName",
			rig.Name
		)

		sequence:SetAttribute(
			"ImpactRigIndex",
			tonumber(rigInfo.ExportRigIndex)
			or index
		)

		rig:SetAttribute(
			"ImpactAnimationSaveName",
			sequence.Name
		)
	end

	Selection:Set({project})

	ChangeHistoryService:SetWaypoint(
		"Impact Animator Import"
	)

	return {
		project=project,
		rigs=rigCount,
		sequences=sequenceCount,
		keyframes=keyframeCount,
		poses=poseCount,
	}
end

importButton.MouseButton1Click:Connect(function()
	local code=
		codeBox.Text:
		upper():
		gsub("%s","")

	if not code:match("^IMP[A-Z0-9]+$") then
		status.Text=
			"INVALID CODE\n"
			.."Impact Animator codes begin with IMP."

		status.TextColor3=RED2
		return
	end

	importButton.Active=false
	importButton.Text="IMPORTING..."
	status.Text=
		"Retrieving multi-rig canonical export..."
	status.TextColor3=RED

	local ok,payload=pcall(
		redeem,
		code
	)

	if not ok then
		status.Text=
			"IMPORT FAILED\n\n"
			..tostring(payload)

		status.TextColor3=RED2
		importButton.Text="IMPORT"
		importButton.Active=true
		return
	end

	local ok2,result=pcall(
		importPayload,
		payload
	)

	if not ok2 then
		status.Text=
			"IMPORT ERROR\n\n"
			..tostring(result)

		status.TextColor3=RED2
		importButton.Text="IMPORT"
		importButton.Active=true
		return
	end

	status.Text=
		"IMPORT COMPLETE\n\n"
		..result.rigs.." avatar rig(s)\n"
		..result.sequences.." KeyframeSequence(s)\n"
		..result.keyframes.." Keyframe(s)\n"
		..result.poses.." Pose node(s)\n\n"
		.."Workspace > "
		..result.project.Name

	status.TextColor3=RED
	importButton.Text="IMPORT"
	importButton.Active=true
end)
